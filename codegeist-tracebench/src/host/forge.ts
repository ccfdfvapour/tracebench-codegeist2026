import { invoke, view } from '@forge/bridge';
import { connectJira } from './client';

async function bounded<T>(task: Promise<T>, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([task, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), 25_000); })]);
  } finally { clearTimeout(timer); }
}

export function connectForge() {
  return connectJira({
    getContext: () => bounded(view.getContext(), 'Jira context is unavailable. Open this app inside its installed Jira issue panel.'),
    invoke: (name, payload) => bounded(invoke(name, payload), name === 'tracebench.save'
      ? 'The save could not be confirmed. Read this comparison fingerprint before retrying; a timed-out write may still complete.'
      : 'Jira did not respond in time. Please try again.'),
  });
}
