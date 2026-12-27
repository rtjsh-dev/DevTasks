import { Router } from 'express';
import { todayIn } from '../lib/dates.js';
import { notFound } from '../lib/errors.js';
import { check, idParam } from '../middleware/http.js';
import { detail, summary, Task } from '../models/task.js';
import { createPersonBody, createTaskBody, importBody, listQuery, moveBody, updatePersonBody, updateTaskBody } from '../schemas.js';
import { toCsv } from '../services/csv.js';
import { createTask, deleteTask, findOwned, importTasks, listTasks, moveTask, updateTask } from '../services/tasks.js';

export const taskRoutes = Router();

taskRoutes.get('/', async (req, res) => {
  const tasks = await listTasks(req.user._id, check(listQuery, req.query));
  res.json({ tasks: tasks.map(summary) });
});

taskRoutes.post('/', async (req, res) => {
  const task = await createTask(req.user, check(createTaskBody, req.body));
  res.status(201).json({ task: detail(task) });
});

taskRoutes.get('/tags', async (req, res) => {
  const tags = await Task.distinct('tags', { userId: req.user._id });
  res.json({ tags: tags.sort() });
});

taskRoutes.get('/export.csv', async (req, res) => {
  const tasks = await Task.find({ userId: req.user._id }).sort({ createdAt: 1 });
  res
    .type('text/csv')
    .attachment(`devtasks-${todayIn(req.user.timeZone)}.csv`)
    .send(toCsv(tasks, req.user.timeZone));
});

taskRoutes.post('/import', async (req, res) => {
  const { csv, dryRun } = check(importBody, req.body);
  res.json(await importTasks(req.user, csv, dryRun));
});

taskRoutes.get('/:id', async (req, res) => {
  const task = await findOwned(req.user._id, idParam(req.params.id, 'Task'));
  res.json({ task: detail(task) });
});

taskRoutes.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id, 'Task');
  const task = await updateTask(req.user, id, check(updateTaskBody, req.body));
  res.json({ task: detail(task) });
});

taskRoutes.patch('/:id/move', async (req, res) => {
  const id = idParam(req.params.id, 'Task');
  const task = await moveTask(req.user, id, check(moveBody, req.body));
  res.json({ task: summary(task) });
});

taskRoutes.delete('/:id', async (req, res) => {
  await deleteTask(req.user._id, idParam(req.params.id, 'Task'));
  res.status(204).end();
});

taskRoutes.post('/:id/people', async (req, res) => {
  const body = check(createPersonBody, req.body);
  const task = await findOwned(req.user._id, idParam(req.params.id, 'Task'));
  task.people.push(body);
  await task.save();
  res.status(201).json({ task: detail(task) });
});

taskRoutes.patch('/:id/people/:personId', async (req, res) => {
  const body = check(updatePersonBody, req.body);
  const task = await findOwned(req.user._id, idParam(req.params.id, 'Task'));
  const person = task.people.id(idParam(req.params.personId, 'Person'));
  if (!person) throw notFound('Person');
  person.set(body);
  await task.save();
  res.json({ task: detail(task) });
});

taskRoutes.delete('/:id/people/:personId', async (req, res) => {
  const task = await findOwned(req.user._id, idParam(req.params.id, 'Task'));
  const person = task.people.id(idParam(req.params.personId, 'Person'));
  if (!person) throw notFound('Person');
  person.deleteOne();
  await task.save();
  res.json({ task: detail(task) });
});
