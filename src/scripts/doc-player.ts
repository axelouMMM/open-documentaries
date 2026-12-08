type PlayerVersion = { label: string; videos: { id: string; title: string; duration: string }[] };

const embed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export function initDocPlayer(root: HTMLElement): void {
  const dataEl = root.querySelector<HTMLScriptElement>('#player-data');
  const frame = root.querySelector<HTMLIFrameElement>('.player iframe');
  if (!dataEl || !frame) return;
  const versions = JSON.parse(dataEl.textContent ?? '[]') as PlayerVersion[];
  const link = root.querySelector<HTMLAnchorElement>('[data-watch]');
  const episodesBox = root.querySelector<HTMLElement>('.episodes');
  let v = 0;
  let e = 0;

  const play = () => {
    const id = versions[v].videos[e].id;
    frame.src = embed(id);
    if (link) link.href = watch(id);
    root.querySelectorAll<HTMLButtonElement>('[data-version]').forEach((b) =>
      b.setAttribute('aria-pressed', String(Number(b.dataset.version) === v)),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-episode]').forEach((b) =>
      b.setAttribute('aria-pressed', String(Number(b.dataset.episode) === e)),
    );
  };

  const renderEpisodes = () => {
    if (!episodesBox) return;
    episodesBox.innerHTML = '';
    versions[v].videos.forEach((video, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn bevel';
      b.dataset.episode = String(i);
      const name = document.createElement('span');
      name.textContent = video.title;
      const d = document.createElement('span');
      d.className = 'label';
      d.textContent = video.duration;
      b.append(name, d);
      episodesBox.append(b);
    });
  };

  root.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement;
    const vb = target.closest<HTMLButtonElement>('[data-version]');
    const eb = target.closest<HTMLButtonElement>('[data-episode]');
    if (vb) {
      v = Number(vb.dataset.version);
      e = 0;
      renderEpisodes();
      play();
    } else if (eb) {
      e = Number(eb.dataset.episode);
      play();
    }
  });
}
