import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Simple API Route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'PERN stack backend is running' });
});

// Note: In production, you would serve your React build from here
// app.use(express.static('dist'));

app.listen(PORT, () => {
  console.log(`Express server running on port ${PORT}`);
});
