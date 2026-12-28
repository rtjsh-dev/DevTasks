import { Router } from 'express';
import { check, idParam } from '../middleware/http.js';
import { publicFocusSession } from '../models/focus-session.js';
import { createFocusSessionBody } from '../schemas.js';
import { focusOnTask, focusOverview, saveFocusSession } from '../services/focus.js';
import { findOwned } from '../services/tasks.js';

export const focusRoutes = Router();

focusRoutes.get('/', async (req, res) => {
  const { recent, ...summary } = await focusOverview(req.user);
  res.json({ ...summary, recent: recent.map(publicFocusSession) });
});

focusRoutes.post('/sessions', async (req, res) => {
  const session = await saveFocusSession(req.user, check(createFocusSessionBody, req.body));
  res.status(201).json({ session: publicFocusSession(session) });
});

focusRoutes.get('/tasks/:id', async (req, res) => {
  const task = await findOwned(req.user._id, idParam(req.params.id, 'Task'));
  res.json(await focusOnTask(req.user._id, task._id));
});
