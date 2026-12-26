import type { MatchRequest, MatchResponse } from '@/lib/ai';
import { Form, type FillResult } from '@/lib/fill';
import { offerDrafts } from '@/lib/draft-buttons';
import { loadGroqKey, loadProfile, loadResume, loadSettings } from '@/lib/storage';

// Injected into the page on demand; its return value goes back to the background script.
export default defineUnlistedScript(async (): Promise<FillResult> => {
  const form = new Form(await loadProfile());
  await form.fillKnown();

  const { questions, apply } = form.unknown();
  let error: string | undefined;
  if (questions.length > 0) {
    const request: MatchRequest = { type: 'match', questions };
    const response: MatchResponse = await browser.runtime.sendMessage(request);
    await apply(response.targets);
    error = response.error;
  }

  // Last, because some sites react to an upload by re-rendering the form.
  const uploads = form.resumeFields();
  form.attachResume(uploads, uploads.length > 0 ? await loadResume() : undefined);
  const result = { ...form.result(), error };
  // Writing takes a while, so it carries on after the toast.
  if (await loadGroqKey()) offerDrafts(form.draftable(), (await loadSettings()).autoDraft);
  return result;
});
