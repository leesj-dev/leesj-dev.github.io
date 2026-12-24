// 관리 화면들이 함께 쓰는 요청과 알림
export const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

/** 목록에 넣을 초안 뱃지. DraftBadge가 있는 화면에서만 쓴다. */
export const draftBadge = () =>
  $<HTMLTemplateElement>('#draft').content.firstElementChild!.cloneNode(true);

export function say(element: HTMLElement, text: string, failed = false) {
  element.textContent = text;
  element.classList.toggle('failed', failed);
}

const section = location.pathname.split('/')[1];
/** 이 화면의 API를 부른다. body가 있으면 저장하는 요청이다. */
export async function call(action: string, body?: object, query: Record<string, string> = {}) {
  const search = new URLSearchParams(query).toString();
  const response = await fetch(
    `/${section}/edit/api/${action}/${search && `?${search}`}`,
    body ? { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body) } : {},
  );
  const result = await response.json().catch(() => ({ error: '개발 서버가 응답하지 않습니다.' }));
  if (!response.ok) throw new Error(result.error);
  return result;
}

const [status, retry] = [$('#media'), $<HTMLButtonElement>('#media-retry')];
/** 새 사진이나 음원을 R2에 올린다. 실패하면 화면 위에 이유와 다시 올리기 버튼을 남긴다. */
export async function publish() {
  retry.hidden = true;
  say(status, 'R2에 올리고 있습니다.');
  try {
    const { pending, failed } = await call('upload', {});
    if (failed.length) {
      const [{ key, reason }] = failed;
      throw new Error(`${key}: ${reason}${failed.length > 1 ? ` 외 ${failed.length - 1}개` : ''}`);
    }
    say(status, pending.length ? '' : 'R2에 올렸습니다.');
  } catch (error) {
    say(status, `R2에 올리지 못했습니다. ${(error as Error).message}`, true);
    retry.hidden = false;
  }
}
retry.onclick = publish;
call('media').then(({ pending }) => {
  if (!pending.length || status.textContent) return;
  say(status, `R2에 올리지 못한 파일이 ${pending.length}개 있습니다.`, true);
  retry.hidden = false;
});

// 글을 저장하면 Astro가 열린 화면을 모두 새로 고친다. 편집하던 화면은 그대로 둔다.
import.meta.hot?.on('vite:beforeFullReload', (payload) => {
  if (payload.path === '*') payload.path = '/none.html';
});

/** 파일을 끌어 놓을 수 있게 한다. */
export function dropFiles(receive: (files: File[], event: DragEvent) => void) {
  const drop = $('#drop');
  addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    drop.hidden = false;
  });
  addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) drop.hidden = true;
  });
  addEventListener('drop', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    drop.hidden = true;
    const files = [...e.dataTransfer.files];
    if (files.length) receive(files, e);
  });
}
