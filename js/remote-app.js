// 드라이브 받아 오기를 앱 상태에 잇는다 (docs/drive-fetch.md). 화면은 js/screen-remote.js.
// 연결(tour-guide.link)이 없으면 아무것도 받지 않고 저장하지도 않는다. 그래서 연결하지 않은 폰은 예전과 같다.
import { parseLink, loadLink, saveLink, forgetLink, loadRemote, saveRemote, fetchTrips, fetchFile, newerTrip, checkDue, gpxStamp, relatedGpx, errorText } from './remote.js';
import { isWalkTrip } from './walk.js';

/**
 * 주소의 #link=…를 읽어 지운다 (열쇠가 방문 기록에 남지 않게 #settings로 바꿈).
 * 돌려줌: null(없음) | {link} | {invalid: true}
 */
export function takeLinkFromHash() {
  if (!location.hash.startsWith('#link=')) return null;
  const link = parseLink(location.hash);
  history.replaceState(null, '', `${location.pathname}${location.search}#settings`);
  return link ? { link } : { invalid: true };
}

/**
 * deps: {
 *   loadText(text, name) → 파싱한 trip(오류 없을 때) 또는 null (state.rejected는 loadText가 채운다),
 *   loadGpx(fileLikes) → 걷기 여행 GPX 저장 (js/walk-app.js walkActions.loadGpx),
 *   render(), settingsOpen() → 지금 설정 화면인지
 * }
 */
export function remoteController(deps) {
  // busy: 'check' | 'pick' | null. message: 화면에 한 줄로 보이는 결과. scan, showQr: 설정 화면 상태
  const ui = { busy: null, message: null, scan: null, showQr: false };

  function setMessage(text, tone = 'muted') {
    ui.message = text ? { text, tone } : null;
  }

  async function check({ background = false } = {}) {
    const link = loadLink();
    if (!link || ui.busy) return;
    ui.busy = 'check';
    if (!background) deps.render();
    const r = await fetchTrips(link);
    ui.busy = null;
    const remote = loadRemote();
    if (!loadLink()) return; // 받는 동안 연결을 지웠다
    remote.checkedAt = new Date().toISOString();
    if (r.error) {
      remote.error = r.error;
      remote.errorMessage = r.message ?? null;
    } else {
      remote.trips = r.trips;
      remote.error = null;
      remote.errorMessage = null;
      // 따라가던 여행이 목록에서 빠졌다 (파일 이름이 규칙에서 벗어남, 폴더 이동·삭제 등). 조용히 멈추지 않고 알린다 (2026-12-16 정합성 검토)
      if (remote.follow && !r.trips.some((t) => t.id === remote.follow.tripId)) {
        remote.lost = { name: remote.follow.name };
        remote.follow = null;
      }
    }
    saveRemote(remote);
    if (!background) setMessage(r.error ? errorText(r) : null, r.error ? 'warn' : 'muted');
    if (!background || !deps.settingsOpen()) deps.render();
  }

  // 여행 하나를 받아 불러온다. 걷기 여행이면 그 여행 폴더의 GPX도 받는다.
  async function pick(tripId) {
    const link = loadLink();
    const remote = loadRemote();
    const t = remote.trips?.find((x) => x.id === tripId);
    if (!link || !t || ui.busy) return;
    ui.busy = 'pick';
    setMessage(`${t.folder} 받는 중…`);
    deps.render();
    const f = await fetchFile(link, t.file.id);
    if (f.error) {
      ui.busy = null;
      setMessage(errorText(f), 'warn');
      deps.render();
      return;
    }
    const trip = deps.loadText(f.text, f.name);
    if (!trip) {
      ui.busy = null;
      setMessage(`"${f.name}"에 형식 오류가 있어 불러오지 않았어요.`, 'warn');
      deps.render();
      return;
    }
    const walk = isWalkTrip(trip);
    // 진행용 파일의 "GPX" 줄에 맞는 GPX만 받는다. 같은 폴더의 선택 경로 GPX 같은 다른 파일은 받지 않는다.
    const names = walk ? [...new Set(trip.days.filter((d) => d.walk?.gpx).map((d) => d.walk.gpx))] : null;
    const want = walk ? relatedGpx(t, names) : [];
    let gpxNote = '';
    let failed = 0;
    if (want.length) {
      const got = [];
      for (const g of want) {
        const r = await fetchFile(link, g.id);
        if (!r.error) got.push({ name: r.name, text: async () => r.text });
      }
      await deps.loadGpx(got);
      failed = want.length - got.length;
      if (failed) gpxNote += ` GPX ${want.length}개 중 ${failed}개는 받지 못했어요.`;
    }
    const skipped = walk ? t.gpx.length - want.length : 0;
    if (skipped) gpxNote += ` 진행용 파일의 GPX 이름과 맞지 않는 GPX ${skipped}개는 받지 않았어요.`;
    const latest = loadRemote();
    latest.follow = { tripId: t.id, title: t.title, fileId: t.file.id, name: t.file.name, updated: t.file.updated, gpx: walk ? gpxStamp(t, names) : null, gpxNames: names };
    latest.lost = null;
    saveRemote(latest);
    ui.busy = null;
    setMessage(`${t.file.name}을 받았어요.${gpxNote}`, failed ? 'warn' : 'muted');
    deps.render();
  }

  return {
    ui,
    check,
    pick,
    /** 연결 글을 저장하고 여행 목록을 받는다. 틀린 글이면 false */
    connect(text) {
      const link = typeof text === 'string' ? parseLink(text) : text;
      if (!link) {
        setMessage('상어투어 연결 주소가 아니에요. 받은 연결 주소나 QR을 그대로 넣어 주세요.', 'warn');
        deps.render();
        return false;
      }
      saveLink(link);
      saveRemote({ trips: null, checkedAt: null, error: null, errorMessage: null, lost: null, follow: null });
      setMessage('연결했어요. 아래 여행 목록에서 받을 여행을 고르세요.');
      check();
      return true;
    },
    forget() {
      forgetLink();
      ui.showQr = false;
      setMessage('연결을 지웠어요. 받아 둔 진행용 파일은 그대로 있어요.');
      deps.render();
    },
    /** 직접 고른 파일을 불러왔다. 연결이 있으면 더는 드라이브의 새 판을 따라가지 않는다. */
    manualLoaded() {
      if (!loadLink()) return;
      const remote = loadRemote();
      if (!remote.follow && !remote.lost) return;
      remote.follow = null;
      remote.lost = null;
      saveRemote(remote);
    },
    due: (now) => checkDue(loadLink(), loadRemote(), now),
    toggleQr() {
      ui.showQr = !ui.showQr;
      deps.render();
    },
    /** 한 줄 알림을 바꾸고 다시 그린다 */
    notify(text, tone) {
      setMessage(text, tone);
      deps.render();
    },
    /** 화면에 넘길 값. 연결도 없고 알릴 말도 없으면 null (설정의 연결 칸만 보임) */
    context() {
      const link = loadLink();
      const remote = link ? loadRemote() : null;
      return { link, remote, newer: link ? newerTrip(remote) : null, ui };
    },
  };
}
