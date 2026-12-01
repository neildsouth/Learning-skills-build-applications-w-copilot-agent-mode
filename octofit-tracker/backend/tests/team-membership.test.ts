import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Team, User } from '../src/models/index.js';

let mongo: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}, 60_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

beforeEach(async () => {
  await Promise.all([Team.deleteMany({}), User.deleteMany({})]);
});

describe('team membership', () => {
  it('assigns new members and transfers existing members without disturbing other users', async () => {
    const previousTeam = await Team.create({ name: 'Previous', mascot: 'Mona' });
    const transferred = await User.create({ name: 'Mona', email: 'mona@example.com', fitnessGoal: 'endurance', team: previousTeam._id });
    const retained = await User.create({ name: 'Hubot', email: 'hubot@example.com', fitnessGoal: 'strength', team: previousTeam._id });
    const newcomer = await User.create({ name: 'Octo', email: 'octo@example.com', fitnessGoal: 'mobility' });
    await Team.updateOne({ _id: previousTeam._id }, { $set: { members: [transferred._id, retained._id] } });

    const response = await request(app).post('/api/teams').send({
      name: 'New team',
      mascot: 'Octocat',
      members: [transferred._id.toString(), newcomer._id.toString()],
    });

    expect(response.status).toBe(201);
    expect(response.body.team.members).toEqual(expect.arrayContaining([transferred._id.toString(), newcomer._id.toString()]));
    const [updatedTransferred, updatedNewcomer, updatedRetained, updatedPreviousTeam] = await Promise.all([
      User.findById(transferred._id),
      User.findById(newcomer._id),
      User.findById(retained._id),
      Team.findById(previousTeam._id),
    ]);
    expect(updatedTransferred?.team?.toString()).toBe(response.body.team._id);
    expect(updatedNewcomer?.team?.toString()).toBe(response.body.team._id);
    expect(updatedRetained?.team?.toString()).toBe(previousTeam._id.toString());
    expect(updatedPreviousTeam?.members.map(String)).toEqual([retained._id.toString()]);
  });

  it('does not change memberships if any submitted member does not exist', async () => {
    const previousTeam = await Team.create({ name: 'Previous', mascot: 'Mona' });
    const member = await User.create({ name: 'Mona', email: 'mona@example.com', fitnessGoal: 'endurance', team: previousTeam._id });
    await Team.updateOne({ _id: previousTeam._id }, { $addToSet: { members: member._id } });

    const response = await request(app).post('/api/teams').send({
      name: 'New team',
      mascot: 'Octocat',
      members: [member._id.toString(), new mongoose.Types.ObjectId().toString()],
    });

    expect(response.status).toBe(404);
    expect(await Team.countDocuments()).toBe(1);
    expect((await User.findById(member._id))?.team?.toString()).toBe(previousTeam._id.toString());
    expect((await Team.findById(previousTeam._id))?.members.map(String)).toEqual([member._id.toString()]);
  });
});
