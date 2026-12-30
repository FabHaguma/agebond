// Reports English questions the parser could not answer, so a later version can handle them.
// Sends the typed question only: result.error can list saved names and events, so it stays here.
export function reportTrickyQuestion(question, { reason, skeleton }, triedGuided = false) {
  if (!question.trim()) return;
  fetch('/api/tricky-questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, reason, skeleton, triedGuided }),
    keepalive: true,
  }).catch(() => {}); // Answering must keep working when the server is unavailable.
}
