export function quizForEmployee(quiz) {
  const questions = typeof quiz.questions === 'string' ? JSON.parse(quiz.questions) : quiz.questions;
  return {
    id: quiz.id,
    title: quiz.title,
    // Explicitly list public fields so new grading metadata stays server-side.
    questions: questions.map(question => ({
      question: question.question,
      type: question.type,
      options: question.options
    }))
  };
}

export function gradeQuiz(questions, answers) {
  if (!Array.isArray(questions) || questions.length === 0) throw new Error('This quiz has no questions');
  if (!answers || typeof answers !== 'object') throw new Error('Answers must be an object or array');
  let correct = 0;
  questions.forEach((question, index) => {
    const answer = answers[index];
    if (question.type !== 'short-text' && Array.isArray(question.options) && question.options.length > 0) {
      const choice = typeof answer === 'number' ? answer :
        (typeof answer === 'string' && /^\d+$/.test(answer) ? Number(answer) : NaN);
      if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) {
        throw new Error(`Please select a valid answer for question ${index + 1}`);
      }
      if (choice === question.answerIndex) correct++;
    } else {
      if (typeof answer !== 'string' || !answer.trim()) {
        throw new Error(`Please answer question ${index + 1}`);
      }
      if (typeof question.correctAnswerText === 'string' &&
          answer.trim().toLowerCase() === question.correctAnswerText.trim().toLowerCase()) correct++;
    }
  });
  const score = Math.round(correct / questions.length * 100);
  return { correct, total: questions.length, score, passed: score >= 70 };
}
