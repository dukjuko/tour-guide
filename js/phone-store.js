// 폰에 남기는 작은 기록(식단표 별점, 상어 도장). { 여행 이름: { 항목: 값 } }으로 한 열쇠에 저장한다.
// 점검 모드에서 남긴 것은 앱을 연 동안만 보이고 저장하지 않는다. 폰 저장 공간이 모자라도 앱을 연 동안은 보인다.

/** @param valid 값이 맞으면 그 값을, 아니면 null을 돌려주는 함수 */
export function phoneStore(storageKey, valid) {
  const trial = new Map(); // 점검 모드에서 남긴 것
  let unsaved = null; // 저장하지 못한 전체 기록

  function readAll() {
    if (unsaved) return unsaved;
    try {
      const all = JSON.parse(localStorage.getItem(storageKey));
      return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    } catch {
      return {};
    }
  }

  return {
    get(tripName, key, inspecting) {
      if (inspecting && trial.has(`${tripName}/${key}`)) return trial.get(`${tripName}/${key}`);
      return valid(readAll()[tripName]?.[key]);
    },
    /** value가 null이거나 맞지 않으면 지운다. 돌려줌: 폰에 저장했는지 */
    set(tripName, key, value, inspecting) {
      if (inspecting) { trial.set(`${tripName}/${key}`, valid(value)); return false; }
      const all = readAll();
      const mine = { ...all[tripName] };
      if (valid(value) === null) delete mine[key];
      else mine[key] = value;
      const next = { ...all, [tripName]: mine };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        unsaved = null;
        return true;
      } catch {
        unsaved = next;
        return false;
      }
    },
  };
}
