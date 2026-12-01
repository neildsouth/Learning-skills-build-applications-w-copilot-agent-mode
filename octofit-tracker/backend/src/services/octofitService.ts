import { isObjectIdOrHexString } from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

type RequestBody = Record<string, unknown>;

function isRequestBody(input: unknown): input is RequestBody {
  return typeof input === 'object' && input !== null && !Array.isArray(input);
}

function requestError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function focusForActivity(type: string) {
  const activityFocuses: Record<string, string> = {
    cycle: 'endurance',
    run: 'endurance',
    walk: 'endurance',
  };
  return activityFocuses[normalize(type)] ?? normalize(type);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!isRequestBody(input)) throw requestError(400, 'Activity details are required');

  const { userId, teamId, type, minutes } = input;
  if (typeof userId !== 'string' || !isObjectIdOrHexString(userId) || typeof teamId !== 'string' || !isObjectIdOrHexString(teamId)) {
    throw requestError(400, 'Valid userId and teamId are required');
  }
  if (typeof type !== 'string' || !type.trim()) {
    throw requestError(400, 'Activity type is required');
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 1) {
    throw requestError(400, 'Minutes must be a positive number');
  }

  const [user, team] = await Promise.all([User.findById(userId), Team.findById(teamId)]);
  if (!user || !team) throw requestError(404, 'User or team not found');

  return Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!isRequestBody(input)) throw requestError(400, 'Team details are required');

  const { name, mascot } = input;
  const members = input.members === undefined ? [] : input.members;
  if (typeof name !== 'string' || !name.trim()) throw requestError(400, 'Team name is required');
  if (typeof mascot !== 'string' || !mascot.trim()) throw requestError(400, 'Team mascot is required');
  if (!Array.isArray(members)) {
    throw requestError(400, 'Members must be an array of valid user IDs');
  }

  const memberIds = [...new Set(members.map((member: unknown) => {
    if (typeof member !== 'string' || !isObjectIdOrHexString(member)) {
      throw requestError(400, 'Members must be an array of valid user IDs');
    }
    return member.toLowerCase();
  }))];
  if (memberIds.length > 0) {
    const existingUsers = await User.countDocuments({ _id: { $in: memberIds } });
    if (existingUsers !== memberIds.length) throw requestError(404, 'One or more team members were not found');
  }

  const team = await Team.create({ name: name.trim(), mascot: mascot.trim(), members: memberIds });
  if (memberIds.length > 0) {
    await Team.updateMany(
      { _id: { $ne: team._id }, members: { $in: memberIds } },
      { $pull: { members: { $in: memberIds } } },
    );
    await User.updateMany({ _id: { $in: memberIds } }, { $set: { team: team._id } });
  }
  return team;
}

export async function getLeaderboard() {
  const [teams, totals] = await Promise.all([
    Team.find().select('name').lean(),
    Activity.aggregate<{ _id: unknown; totalPoints: number }>([
      { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    ]),
  ]);
  const pointsByTeam = new Map(totals.map(({ _id, totalPoints }) => [String(_id), totalPoints]));
  return teams
    .map((team) => ({
      teamName: team.name,
      totalPoints: pointsByTeam.get(String(team._id)) ?? 0,
    }))
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((team, index) => ({ ...team, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: normalize(userEmail) }).select('fitnessGoal').lean();
  if (!user) throw requestError(404, 'User not found');

  const [activities, workouts] = await Promise.all([
    Activity.find({ user: user._id }).sort({ occurredAt: -1 }).limit(5).select('type').lean(),
    Workout.find().sort({ title: 1 }).lean(),
  ]);
  const goal = normalize(user.fitnessGoal);
  const recentTypes = activities.map(({ type }) => type);
  const recentFocuses = new Set(recentTypes.map(focusForActivity));

  return workouts
    .map((workout) => {
      const focus = normalize(workout.focus);
      if (focus === goal) {
        return { ...workout, reason: `Matches your ${user.fitnessGoal} fitness goal.`, score: 2 };
      }
      const recentType = recentTypes.find((type) => focusForActivity(type) === focus);
      if (recentType || recentFocuses.has(focus)) {
        return { ...workout, reason: `Builds on your recent ${recentType ?? focus} activity.`, score: 1 };
      }
      return { ...workout, reason: `Supports your ${user.fitnessGoal} fitness goal.`, score: 0 };
    })
    .sort((left, right) => right.score - left.score)
    .filter(({ score }) => score > 0)
    .map(({ score: _score, ...suggestion }) => suggestion);
}

export { User };
