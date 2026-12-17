'use client';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { api } from '../lib/api';
import type { Question, QuizResult } from '../lib/m5-types';

// Client part of the ISR /quiz page: the questions arrive pre-rendered, the answering happens in the browser.
export function QuizForm({ questions }: { questions: Question[] }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const done = Object.keys(answers).length;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (done < questions.length) { setError('Please answer every question.'); return; }
    setSending(true); setError('');
    try {
      const result = await api<QuizResult>('/quiz/submit', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({ answers: Object.entries(answers).map(([questionId, optionIndex]) => ({ questionId: Number(questionId), optionIndex })) }),
      });
      router.push(`/quiz/result/${result.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="quiz">
      {questions.map((q, i) => (
        <fieldset key={q.id} className="panel">
          <legend>{i + 1}. {q.text}</legend>
          {q.options.map((o, idx) => (
            <label key={idx} className={`option ${answers[q.id] === idx ? 'picked' : ''}`}>
              <input type="radio" name={`q${q.id}`} checked={answers[q.id] === idx} onChange={() => setAnswers(a => ({ ...a, [q.id]: idx }))} />
              {o.label}
            </label>
          ))}
        </fieldset>
      ))}
      <div className="row">
        <button disabled={sending}>{sending ? 'Scoring…' : 'See my result'}</button>
        <span className="status">{done} of {questions.length} answered</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
