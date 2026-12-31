// 드라이브 받아 오기를 앱 상태에 잇는다 (docs/drive-fetch.md). 화면은 js/screen-remote.js.
// 연결(tour-guide.link)이 없으면 아무것도 받지 않고 저장하지도 않는다. 그래서 연결하지 않은 폰은 예전과 같다.
import { parseLink, loadLink, saveLink, forgetLink, loadRemote, saveRemote, fetchTrips, fetchFile, newerTrip, checkDue, gpxStamp, relatedGpx, errorText, loadCopy, keepCopies } from './remote.js';
import { driveIdsBeforeEle } from './walk-store.js';
import { isWalkTrip } from './walk.js';
import { josa } from './screen-parts.js';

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
 *   splitGpx([{name, id, updated}]) → {fetch, kept} 다시 받을 GPX와 폰에 같은 것이 있는 GPX (walkActions.splitGpx),
 *   storageFull() → 방금 loadText가 폰 저장 공간이 모자라 저장하지 못했는지,
 *   render(), typing() → 지금 입력 칸이 있는 화면인지 (뒤에서 확인한 결과로 다시 그리면 입력 중인 값이 지워진다)
 * }
 */
export function remoteController(deps) {
  // busy: 'check' | 'pick' | null. pickId: 받는 중인 여행 번호. message: 화면에 한 줄로 보이는 결과. scan, showQr: 설정 화면 상태
  // bannerNote: 맨 위 새 판 띠를 눌러 받은 결과 {text, tone, at}. 설정 밖 화면에서 띠 자리에 잠깐 보인다
  // (2026-12-16 다듬기 점검: 띠로 받다가 실패하면 설정 화면에만 적혀 있었고, 성공하면 띠가 말없이 사라졌다)
  const ui = { busy: null, pickId: null, message: null, scan: null, showQr: false, bannerNote: null };
  let session = 0; // 새로 연결할 때마다 바뀐다. 앞 연결로 받던 것은 끝나도 버린다 (2026-12-22)

  // 고도를 읽지 않던 앱 버전에서 받은 GPX는 아직 받지 않은 것으로 적어, 맨 위 띠와 "새로 받기"로 고도까지 다시 받게 한다.
  // 다시 받기 전까지는 폰에 있는 GPX를 그대로 쓴다 (2026-12-22, 걷기 홈의 고도 그림)
  function askGpxAgain() {
    const remote = loadRemote();
    if (!remote.follow?.gpx) return;
    const old = driveIdsBeforeEle().filter((id) => id in remote.follow.gpx);
    if (!old.length) return;
    for (const id of old) delete remote.follow.gpx[id];
    saveRemote(remote);
  }
  askGpxAgain();

  function idle() {
    ui.busy = null;
    ui.pickId = null;
  }

  function setMessage(text, tone = 'muted') {
    ui.message = text ? { text, tone } : null;
  }

  async function check({ background = false } = {}) {
    const link = loadLink();
    if (!link || ui.busy) return;
    ui.busy = 'check';
    if (!background) {
      setMessage(null); // 누른 뒤 "확인 중…"이 바로 보이게 다시 그린다 (2026-12-16 덕주 요청: 받는 3초 동안 화면에 변화가 없었다)
      deps.render();
    }
    const mine = session;
    const r = await fetchTrips(link);
    if (mine !== session) return; // 받는 동안 새로 연결했다
    idle();
    const remote = loadRemote();
    if (!loadLink()) return; // 받는 동안 연결을 지웠다
    remote.checkedAt = new Date().toISOString();
    if (r.error) {
      remote.error = r.error;
      remote.errorMessage = r.message ?? null;
    } else {
      remote.trips = r.trips;
      keepCopies(r.trips); // 목록에서 빠진 진행용 파일의 받아 둔 글은 지운다
      remote.error = null;
      remote.errorMessage = null;
      // 따라가던 여행이 목록에서 빠졌다 (파일 이름이 규칙에서 벗어남, 폴더 이동·삭제 등). 조용히 멈추지 않고 알린다 (2026-12-16 정합성 검토)
      if (remote.follow && !r.trips.some((t) => t.id === remote.follow.tripId)) {
        remote.lost = { name: remote.follow.name };
        remote.follow = null;
      }
    }
    saveRemote(remote);
    if (!background) {
      // 따라가는 여행이 있으면 "지금 여행" 카드가 결과(새 버전 있음·없음·확인 못 함)를 말하고, 빠졌으면 그 줄이 알린다
      if (remote.follow || remote.lost) setMessage(null);
      else if (r.error) setMessage(errorText(r), 'warn');
      else setMessage(`여행 목록을 받았어요 (${remote.trips.length}개).`, 'done');
    }
    if (!background || !deps.typing()) deps.render();
  }

  // 여행 하나를 받아 불러온다. 걷기 여행이면 그 여행 폴더의 GPX도 받는다.
  // 돌려줌: 그 여행을 불러왔으면 true (GPX 일부를 받지 못했어도)
  // fromBanner: 맨 위 띠를 눌렀으면 결과를 띠 자리에도 남긴다 (설정 화면의 결과 한 줄은 그대로)
  async function pick(tripId, { fromBanner = false } = {}) {
    const link = loadLink();
    const remote = loadRemote();
    const t = remote.trips?.find((x) => x.id === tripId);
    if (!link || !t || ui.busy) return;
    const mine = session;
    ui.busy = 'pick';
    ui.pickId = t.id;
    ui.bannerNote = null;
    setMessage(`${t.title} 버전 ${t.file.edition} 받는 중…`);
    deps.render();
    const done = (text, tone) => {
      idle();
      setMessage(text, tone);
      if (fromBanner) ui.bannerNote = { text, tone, at: Date.now() };
      deps.render();
    };
    // 같은 파일(드라이브 번호·고친 시각이 목록과 같음)을 받아 둔 적이 있으면 다시 받지 않는다 (2026-12-16 덕주 결정)
    const copy = loadCopy(t.file);
    let f = copy;
    if (!copy) {
      f = await fetchFile(link, t.file.id);
      if (mine !== session) return; // 받는 동안 새로 연결했다
      if (f.error) {
        done(errorText(f), 'warn');
        return;
      }
    }
    const trip = deps.loadText(f.text, f.name);
    if (!trip) {
      done(deps.storageFull() ? `폰 저장 공간이 모자라 "${f.name}"을 저장하지 못했어요.` : `"${f.name}"에 형식 오류가 있어 불러오지 않았어요.`, 'warn');
      return;
    }
    if (!copy) keepCopies(loadRemote().trips, { id: t.file.id, updated: f.updated ?? t.file.updated, name: f.name, text: f.text });
    const walk = isWalkTrip(trip);
    // 진행용 파일의 "GPX" 줄에 맞는 GPX만 받는다. 같은 폴더의 선택 경로 GPX 같은 다른 파일은 받지 않는다.
    const names = walk ? [...new Set(trip.days.filter((d) => d.walk?.gpx).map((d) => d.walk.gpx))] : null;
    const want = walk ? relatedGpx(t, names) : [];
    // 폰에 같은 드라이브 파일·같은 고친 시각으로 저장된 GPX는 다시 받지 않는다
    const { fetch: need, kept } = want.length ? deps.splitGpx(want) : { fetch: [], kept: [] };
    let gpxNote = '';
    const failedIds = new Set(); // 받지 못한 GPX
    let saved = 0;
    let unsaved = 0;
    if (need.length) {
      const got = [];
      for (const g of need) {
        const r = await fetchFile(link, g.id);
        if (mine !== session) return;
        if (r.error) failedIds.add(g.id);
        else got.push({ name: r.name, text: async () => r.text, src: { id: g.id, updated: r.updated ?? g.updated } });
      }
      const results = await deps.loadGpx(got);
      saved = Array.isArray(results) ? results.filter((x) => x.ok).length : got.length;
      if (failedIds.size) gpxNote += ` GPX ${need.length}개 중 ${failedIds.size}개는 받지 못했어요. 설정에서 "GPX 받기"를 누르면 다시 받아요.`;
      unsaved = got.length - saved;
      if (unsaved) gpxNote += ` 받은 GPX ${unsaved}개는 저장하지 않았어요 (이유는 설정에).`;
      // 저장 공간이 모자라 저장하지 못한 GPX도 받지 않은 것으로 적어, 공간을 비운 뒤 다시 받을 수 있게 한다 (2026-12-23 정합성 검토).
      // loadGpx는 넘긴 파일마다 결과 하나를 같은 순서로 돌려준다.
      const full = Array.isArray(results) ? got.filter((g, i) => results[i]?.full) : [];
      if (full.length) gpxNote += ' 폰 저장 공간을 비운 뒤 설정에서 "GPX 받기"를 누르면 다시 받아요.';
      for (const g of full) failedIds.add(g.src.id);
    }
    const skipped = walk ? t.gpx.length - want.length : 0;
    if (skipped) gpxNote += ` 진행용 파일의 GPX 이름과 맞지 않는 GPX ${skipped}개는 받지 않았어요.`;
    const latest = loadRemote();
    // 받지 못한 GPX는 받은 것으로 적지 않는다. 그래야 "새로 받기"와 맨 위 띠로 다시 받을 수 있다
    // (2026-12-22 정합성 검토: GPX만 실패하면 버튼이 "받음"으로 잠겨 다시 받을 길이 없었다)
    const stamp = walk ? Object.fromEntries(Object.entries(gpxStamp(t, names)).filter(([id]) => !failedIds.has(id))) : null;
    latest.follow = { tripId: t.id, title: t.title, fileId: t.file.id, name: t.file.name, updated: t.file.updated, gpx: stamp, gpxNames: names };
    latest.lost = null;
    saveRemote(latest);
    // 결과 한 줄: 무엇을 받았는지 (몇 판, GPX 몇 개), 폰에 있던 것을 그대로 썼으면 그것도
    const total = saved + kept.length;
    const what = total ? `${t.title} 버전 ${t.file.edition}${josa(t.file.edition, '과', '와')} GPX ${total}개를` : `${t.title} 버전 ${t.file.edition}${josa(t.file.edition, '을', '를')}`;
    const fetched = !copy || need.length > 0;
    const reused = [copy ? '진행용 파일' : null, kept.length ? `GPX ${kept.length}개` : null].filter(Boolean);
    let head = `${what} 받았어요.`;
    if (!fetched) head = `${what} 폰에 있던 것으로 열었어요. 드라이브와 같아 다시 받지 않았어요.`;
    else if (reused.length) head = `${what} 준비했어요. 폰에 있던 ${reused.join('과 ')}${kept.length ? '는' : '은'} 드라이브와 같아 다시 받지 않았어요.`;
    done(`${head}${gpxNote}`, failedIds.size || unsaved ? 'warn' : 'done');
    if (latest.error) check({ background: true }); // 앞선 확인이 실패했으면 지금 다시 확인한다 (받아 놓고도 "확인하지 못했어요"가 남지 않게)
    return true;
  }

  return {
    ui,
    check,
    pick,
    /** 연결 글을 저장하고 여행 목록을 받는다. 틀린 글이거나 저장하지 못하면 false */
    connect(text) {
      const link = typeof text === 'string' ? parseLink(text) : text;
      if (!link) {
        setMessage('상어투어 연결 주소가 아니에요. 받은 연결 주소나 QR을 그대로 넣어 주세요.', 'warn');
        deps.render();
        return false;
      }
      // 전에는 여기서 멈춰, 연결 주소로 연 앱이 "불러오는 중…"에 머물렀다 (2026-12-25)
      if (!saveLink(link)) {
        setMessage('폰 저장 공간이 모자라 연결을 저장하지 못했어요. 폰 저장 공간을 비운 뒤 연결 주소나 QR로 다시 연결해 주세요.', 'warn');
        deps.render();
        return false;
      }
      session += 1;
      idle(); // 앞 연결로 받던 것이 있어도 새 연결의 목록을 바로 받는다
      saveRemote({ trips: null, checkedAt: null, error: null, errorMessage: null, lost: null, follow: null });
      check();
      setMessage('연결했어요. 여행 목록을 받는 중…', 'done');
      deps.render();
      return true;
    },
    forget() {
      forgetLink();
      ui.showQr = false;
      ui.bannerNote = null;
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
    due: (now, everyMs) => checkDue(loadLink(), loadRemote(), now, everyMs),
    /** 띠 자리의 받기 결과를 닫는다 */
    closeBannerNote() {
      ui.bannerNote = null;
      deps.render();
    },
    /** 화면을 옮겼다: 연결 QR(열쇠)은 닫고, 설정을 떠났으면 지난 결과 한 줄을 지운다 */
    left({ name, part }) {
      if (name !== 'settings' || part !== 'link') ui.showQr = false;
      if (name !== 'settings' && !ui.busy) setMessage(null);
    },
    toggleQr() {
      ui.showQr = !ui.showQr;
      deps.render();
    },
    /** 한 줄 알림을 바꾸고 다시 그린다 */
    notify(text, tone) {
      setMessage(text, tone);
      deps.render();
    },
    /** 화면에 넘길 값. 연결이 없으면 link와 remote가 null */
    context() {
      const link = loadLink();
      const remote = link ? loadRemote() : null;
      return { link, remote, newer: link ? newerTrip(remote) : null, ui };
    },
  };
}
