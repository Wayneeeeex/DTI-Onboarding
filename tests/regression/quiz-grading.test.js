import test from 'node:test';
import assert from 'node:assert/strict';
import { quizForEmployee, gradeQuiz } from '../../server/services/quizGrading.js';

const questions = [
  { question: 'Choose B', type: 'multiple-choice', options: ['A', 'B'], answerIndex: 1, explanation: 'B is correct' },
  // Legacy short-text questions may still have options from the builder.
  { question: 'Name the department', type: 'short-text', options: ['Old option'], correctAnswerText: 'DTI' }
];

test('employee quiz payloads omit grading keys and private metadata without modifying the source', () => {
  for (const storedQuestions of [questions, JSON.stringify(questions)]) {
    const result = quizForEmployee({ id: 'quiz-1', title: 'Orientation', questions: storedQuestions });
    assert.equal(result.id, 'quiz-1');
    assert.equal(result.questions.length, 2);
    assert.equal(result.questions[0].options[1], 'B');
    assert.equal(result.questions[1].type, 'short-text');
    assert.doesNotMatch(JSON.stringify(result), /answerIndex|correctAnswerText|explanation/);
  }
  assert.equal(questions[0].answerIndex, 1);
  assert.equal(questions[1].correctAnswerText, 'DTI');
});

test('grading returns authoritative counts and handles short text with legacy options', () => {
  assert.deepEqual(gradeQuiz(questions, { 0: 1, 1: '  dti  ' }), { correct: 2, total: 2, score: 100, passed: true });
  assert.deepEqual(gradeQuiz(questions, { 0: 0, 1: 'DTI' }), { correct: 1, total: 2, score: 50, passed: false });
  assert.deepEqual(gradeQuiz(questions, ['1', 'incorrect']), { correct: 1, total: 2, score: 50, passed: false });
});

test('blank, missing, and out-of-range answers cannot count as correct choices', () => {
  for (const answer of [null, false, '', ' ', [], {}, -1, 2, 0.5]) {
    assert.throws(() => gradeQuiz(questions, { 0: answer, 1: 'DTI' }), /valid answer/);
  }
  assert.throws(() => gradeQuiz(questions, { 0: 1 }), /Please answer question 2/);
  assert.throws(() => gradeQuiz(questions, 'invalid'), /Answers must/);
  assert.throws(() => gradeQuiz([], {}), /no questions/);
});

test('the 70 percent passing threshold is applied on the server', () => {
  const tenQuestions = Array.from({ length: 10 }, () => questions[0]);
  const answers = Array.from({ length: 10 }, (_, index) => index < 7 ? 1 : 0);
  assert.equal(gradeQuiz(tenQuestions, answers).passed, true);
  answers[6] = 0;
  assert.equal(gradeQuiz(tenQuestions, answers).passed, false);
});
