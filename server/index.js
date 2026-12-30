import express from 'express';
import { openQuestionStore, parseReport } from './questionStore.js';

const app = express();
app.set('trust proxy', 2); // Caddy, then Nginx: makes req.ip the visitor's address.
app.use(express.json({ limit: '10kb' }));

// POST /api/tricky-questions — saves an English question the app could not answer.
// There is no public way to read them back; use questions.js on the server.
const questions = openQuestionStore();
const REPORTS_PER_MINUTE = 30;
const recentReports = new Map();
setInterval(() => recentReports.clear(), 60_000).unref();

app.post('/api/tricky-questions', (req, res) => {
  const count = (recentReports.get(req.ip) ?? 0) + 1;
  recentReports.set(req.ip, count);
  if (count > REPORTS_PER_MINUTE) return res.status(429).json({ error: 'Too many reports. Try again in a minute.' });

  const report = parseReport(req.body);
  if (!report) return res.status(400).json({ error: 'A question of up to 350 characters and a reason are required.' });

  try {
    questions.record(report);
    res.status(204).end();
  } catch (err) {
    console.error('Could not save a tricky question:', err);
    res.status(500).json({ error: 'The question could not be saved' });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`AgeBond server listening on port ${PORT}`));
