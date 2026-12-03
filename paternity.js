(() => {
  const root = document.getElementById("paternityLeave");
  if (!root) return;

  root.innerHTML = `
    <h2>배우자 출산전후휴가 계산기</h2>
    <form class="paternity-form" novalidate>
      <div class="paternity-grid">
        <label>출산예정일 <input id="paternityDue" type="date"></label>
        <label>실제 출산일 <input id="paternityBirth" type="date"></label>
      </div>
      <p>출산 전이라면 예정일만 입력하세요. 출산 후에는 두 날짜를 입력하면 전체 사용 가능 기간을 확인할 수 있어요.</p>
      <h3>휴가 구간 최대 4개</h3>
      <p>사용했거나 사용할 날짜를 입력하세요. 사용 가능 기간만 확인하려면 구간을 비워 두세요.</p>
      <div id="paternityPeriods"></div>
      <button type="button" id="paternityAdd">구간 추가</button>
      <details>
        <summary>근무일과 휴일 설정</summary>
        <p>기본값은 월~금 근무이며 2025~2027년 대한민국 공휴일을 제외해요. 회사 휴무일과 교대근무일은 실제 근무표에 맞게 설정하세요.</p>
        <fieldset class="paternity-weekdays">
          <legend>매주 근무하는 요일</legend>
          ${[..."일월화수목금토"].map((day, index) => `
            <label><input type="checkbox" value="${index}" ${index > 0 && index < 6 ? "checked" : ""}> ${day}</label>
          `).join("")}
        </fieldset>
        <div class="paternity-grid">
          <label>추가로 쉬는 날
            <input id="paternityDaysOff" type="text" placeholder="2026-12-25" aria-describedby="paternityDateHelp">
          </label>
          <label>추가로 근무하는 날
            <input id="paternityWorkdays" type="text" placeholder="2026-12-26" aria-describedby="paternityDateHelp">
          </label>
        </div>
        <div class="paternity-grid">
          <label>달력에 없는 공휴일
            <input id="paternityPublicHolidays" type="text" aria-describedby="paternityPublicHolidayHelp paternityDateHelp">
          </label>
        </div>
        <p id="paternityPublicHolidayHelp">새로 지정된 임시공휴일이나 자동 반영 범위 밖의 공휴일을 추가하세요. 이 날짜는 법정 마감일 계산에도 반영돼요.</p>
        <p id="paternityDateHelp">YYYY-MM-DD 형식으로 입력하세요. 여러 날짜는 쉼표나 공백으로 구분하세요.</p>
      </details>
      <div class="btn-wrap"><button type="submit">계산하기</button></div>
      <p id="paternityError" role="alert" hidden></p>
      <div id="paternityResult" class="paternity-result-area" tabindex="-1" hidden></div>
    </form>
    <div class="info">
      <p class="desc">2026년 9월 18일부터 출산예정일 50일 전부터 사용할 수 있어요. 실제 출산 다음 날부터 120일 안에 모두 사용해야 해요. 120일째가 토요일·일요일·공휴일이면 그다음 공휴일이 아닌 평일까지 사용할 수 있어요.</p>
      <p class="desc">유급 20일을 최대 3번 나누어 총 4구간으로 쓸 수 있어요. 근로제공 의무가 없는 날은 휴가 일수에서 빼고, 휴일만 사이에 낀 구간은 분할로 세지 않아요.</p>
      <p class="desc">2025년 2월 23일부터 20일로 확대됐어요. 시행 당시 종전 휴가를 사용 중이거나, 사용한 뒤 청구기한이 남아 있던 경우에도 적용돼요. 2025년 시행일 이전 출산 건은 당시 사용 여부와 청구기한을 고용노동부 1350에서 확인하세요.</p>
      <p class="desc"><a href="https://law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&amp;lsJoLnkSeq=1010788449">남녀고용평등법 제18조의2</a> · <a href="https://www.moel.go.kr/news/achievements/view.do?bbs_seq=20261000053">고용노동부 시행 안내</a> · <a href="https://1350.moel.go.kr/rtmview.do?id=1000321356">고용노동부 사용기한 안내</a> · <a href="https://www.work24.go.kr/cm/c/f/1100/selecSystInfo.do?systClId=SC00000247&amp;systId=SI00000395">고용24 휴가·급여 안내</a></p>
    </div>`;

  const form = root.querySelector("form");
  const field = (id) => document.getElementById(id);
  const periods = field("paternityPeriods");
  const addButton = field("paternityAdd");
  const error = field("paternityError");
  const result = field("paternityResult");
  const completed = new Set();
  const dayMs = 86400000;

  function parseDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const date = new Date(value);
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
      ? +date / dayMs
      : NaN;
  }

  const formatDay = (day) => new Date(day * dayMs).toISOString().slice(0, 10);
  const start2025 = parseDay("2025-02-23");
  const start2026 = parseDay("2026-09-18");

  // 우주항공청 월력요항과 이후 고시를 반영합니다. 일요일은 요일로 처리합니다.
  // https://www.kasa.go.kr/prog/plcyBrf/brief/kor/sub01_01_04/view.do?plcyBrfNo=202
  // https://www.kasa.go.kr/prog/plcyBrf/brief/kor/sub01_01_04/view.do?plcyBrfNo=431
  const publicHolidaysByYear = {
    2025: "01-01 01-27 01-28 01-29 01-30 03-01 03-03 05-05 05-06 06-03 06-06 08-15 10-03 10-05 10-06 10-07 10-08 10-09 12-25",
    2026: "01-01 02-16 02-17 02-18 03-01 03-02 05-01 05-05 05-24 05-25 06-03 06-06 07-17 08-15 08-17 09-24 09-25 09-26 10-03 10-05 10-09 12-25",
    2027: "01-01 02-06 02-07 02-08 02-09 03-01 05-01 05-03 05-05 05-13 06-06 07-17 07-19 08-15 08-16 09-14 09-15 09-16 10-03 10-04 10-09 10-11 12-25 12-27",
  };
  const publicHolidays = new Set(Object.entries(publicHolidaysByYear)
    .flatMap(([year, dates]) => dates.split(" ").map((date) => parseDay(`${year}-${date}`))));
  const weekday = (day) => new Date(day * dayMs).getUTCDay();

  function renameRows() {
    [...periods.children].forEach((row, index) => {
      row.querySelector("legend").textContent = `${index + 1}구간`;
      row.querySelector("button").setAttribute("aria-label", `${index + 1}구간 삭제`);
    });
    addButton.disabled = periods.children.length >= 4;
  }

  function addRow() {
    const row = document.createElement("fieldset");
    row.innerHTML = `
      <legend></legend>
      <div class="paternity-grid">
        <label>시작일 <input type="date" class="paternity-start"></label>
        <label>종료일 <input type="date" class="paternity-end"></label>
      </div>
      <button type="button" class="paternity-remove">삭제</button>`;
    periods.append(row);
    row.querySelector("button").addEventListener("click", () => {
      row.remove();
      renameRows();
      clearFeedback();
      addButton.focus();
    });
    renameRows();
    return row;
  }

  function clearFeedback() {
    result.hidden = true;
    error.hidden = true;
    form.querySelector("[aria-invalid]")?.removeAttribute("aria-invalid");
  }

  function fail(input, message) {
    error.textContent = message;
    error.hidden = false;
    input.closest("details")?.setAttribute("open", "");
    input.setAttribute("aria-invalid", "true");
    input.focus();
  }

  function parseOverrides(input) {
    const tokens = input.value.trim().split(/[\s,]+/).filter(Boolean);
    return new Set(tokens.map(parseDay));
  }

  addRow();
  addButton.addEventListener("click", () => {
    clearFeedback();
    addRow().querySelector("input").focus();
  });
  form.addEventListener("input", clearFeedback);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearFeedback();
    const dueInput = field("paternityDue");
    const birthInput = field("paternityBirth");
    const due = parseDay(dueInput.value);
    const birth = parseDay(birthInput.value);
    const projected = !Number.isFinite(birth);
    if (birthInput.validity.badInput || (birthInput.value && projected)) {
      return fail(birthInput, "실제 출산일을 올바르게 입력하세요.");
    }
    if (dueInput.validity.badInput || (dueInput.value && !Number.isFinite(due))) {
      return fail(dueInput, "출산예정일을 올바르게 입력하세요.");
    }
    const reference = projected ? due : birth;
    if (!Number.isFinite(reference)) return fail(dueInput, "예정일이나 실제 출산일을 입력하세요.");

    // Historical claims can depend on leave already taken or ongoing at commencement.
    if (reference < start2025) {
      return fail(projected ? dueInput : birthInput,
        "2025-02-23 이전 출산 건은 시행일 당시 사용 중이었는지, 종전 90일 청구기한이 남아 있었는지에 따라 적용 기준이 달라져요. 고용노동부 1350에서 확인하세요.");
    }

    const publicHolidaysInput = field("paternityPublicHolidays");
    const extraPublicHolidays = parseOverrides(publicHolidaysInput);
    if (extraPublicHolidays.has(NaN)) {
      return fail(publicHolidaysInput, "공휴일을 YYYY-MM-DD 형식으로 입력하세요.");
    }
    const isListedHoliday = (day) => publicHolidays.has(day) || extraPublicHolidays.has(day);
    const day120 = reference + 120;
    let deadline = day120;
    while (weekday(deadline) === 6 || weekday(deadline) === 0 || isListedHoliday(deadline)) {
      deadline++;
    }
    const prenatalStart = Number.isFinite(due) ? Math.max(start2026, due - 50) : null;
    const lower = prenatalStart !== null && prenatalStart <= deadline
      ? Math.min(reference, prenatalStart)
      : reference;
    const weekdays = new Set([...form.querySelectorAll(".paternity-weekdays input:checked")]
      .map((input) => Number(input.value)));
    const daysOffInput = field("paternityDaysOff");
    const workdaysInput = field("paternityWorkdays");
    const daysOff = parseOverrides(daysOffInput);
    const workdays = parseOverrides(workdaysInput);
    if (daysOff.has(NaN)) return fail(daysOffInput, "추가로 쉬는 날을 YYYY-MM-DD 형식으로 입력하세요.");
    if (workdays.has(NaN)) return fail(workdaysInput, "추가로 근무하는 날을 YYYY-MM-DD 형식으로 입력하세요.");
    if ([...workdays].some((day) => daysOff.has(day))) {
      return fail(workdaysInput, "같은 날짜가 휴일과 근무일에 모두 있어요. 한쪽에서 지워 주세요.");
    }
    const isWorkday = (day) => workdays.has(day) ||
      (!daysOff.has(day) && !isListedHoliday(day) && weekdays.has(weekday(day)));
    let firstWorkday = lower;
    while (firstWorkday <= deadline && !isWorkday(firstWorkday)) {
      firstWorkday++;
    }

    const ranges = [];
    for (const [index, row] of [...periods.children].entries()) {
      const label = `${index + 1}구간`;
      const startInput = row.querySelector(".paternity-start");
      const endInput = row.querySelector(".paternity-end");
      if (!startInput.value && !endInput.value &&
          !startInput.validity.badInput && !endInput.validity.badInput) continue;
      const start = parseDay(startInput.value);
      const end = parseDay(endInput.value);
      if (!Number.isFinite(start)) return fail(startInput, `${label} 시작일을 입력하세요.`);
      if (!Number.isFinite(end) || end < start) {
        return fail(endInput, `${label} 종료일을 시작일과 같거나 그 이후로 입력하세요.`);
      }
      if (start < start2025) {
        return fail(startInput, `${label}에 2025-02-23 이전 사용일이 있어요. 당시 사용 상태와 종전 청구기한을 고용노동부 1350에서 확인하세요.`);
      }
      if (start < reference) {
        if (start < start2026) {
          // Pre-amendment guidance allowed a spell spanning the birth or due date.
          const includesBirth = end >= reference;
          const includesDue = Number.isFinite(due) && start <= due && due <= end;
          if (!includesBirth && !includesDue) {
            return fail(startInput, `${label}은 2026-09-18 전 시작하는 구간이에요. 출산일 또는 예정일을 포함하도록 시작일과 종료일을 확인하세요.`);
          }
        } else if (prenatalStart === null) {
          return fail(dueInput, `${label} 출산 전 사용 가능 여부를 확인하려면 예정일을 입력하세요.`);
        } else if (start < prenatalStart) {
          return fail(startInput, `${label} 시작일을 ${formatDay(prenatalStart)} 이후로 입력하세요.`);
        }
      }
      if (start > deadline) return fail(startInput, `${label} 시작일이 사용 기한 ${formatDay(deadline)}을 넘었어요.`);
      if (end > deadline) return fail(endInput, `${label} 종료일을 ${formatDay(deadline)}까지로 변경하세요.`);
      ranges.push({ start, end, startInput, endInput, label });
    }

    ranges.sort((a, b) => a.start - b.start);
    let used = 0;
    let blocks = 0;
    let previous;
    const breakdown = [];
    for (const range of ranges) {
      if (previous && range.start <= previous.end) {
        return fail(range.startInput, `${range.label}이 ${previous.label}과 겹쳐요. 두 구간의 시작일과 종료일을 확인하세요.`);
      }
      let workingStart = range.start;
      while (workingStart <= range.end && !isWorkday(workingStart)) {
        workingStart++;
      }
      let days = 0;
      for (let day = workingStart; day <= range.end; day++) {
        if (isWorkday(day)) days++;
      }
      if (!days) return fail(range.endInput, `${range.label}에 근무일이 없어요. 날짜나 근무일 설정을 확인하세요.`);
      used += days;
      if (used > 20) return fail(range.endInput, `${range.label}까지 합하면 ${used}일이에요. 전체 휴가를 20일 이하로 줄여 주세요.`);
      let separated = !previous;
      if (previous) {
        for (let day = previous.end + 1; day < range.start; day++) {
          if (isWorkday(day)) {
            separated = true;
            break;
          }
        }
      }
      if (separated) blocks++;
      const startNote = workingStart > range.start ? ` · 첫 사용일 ${formatDay(workingStart)}` : "";
      breakdown.push(`<li>${range.label} ${days}일${startNote}</li>`);
      previous = range;
    }

    const notes = [];
    if (deadline > day120) {
      notes.push(`120일째인 ${formatDay(day120)}이 주말 또는 공휴일이어서 마지막 사용일은 ${formatDay(deadline)}이에요.`);
    }
    if (firstWorkday > deadline) {
      notes.push("입력한 근무표에서 사용 가능 기간 내 근무일을 찾지 못했어요.");
    } else if (firstWorkday > lower) {
      notes.push(`근무표상 첫 사용 가능일은 ${formatDay(firstWorkday)}이에요.`);
    }
    if (formatDay(deadline) >= "2028-01-01") {
      notes.push("2028년 이후 공휴일은 자동 반영되지 않아요. 달력에 없는 공휴일을 입력해 마감일과 사용 일수를 확인하세요.");
    }
    if (ranges.length) notes.push("공휴일 달력과 입력한 근무일 설정을 기준으로 집계했어요.");
    if (projected) notes.push("예정일 기준 모의계산이에요. 실제 출산일이 달라지면 마지막 사용일과 구간의 사용 가능 여부, 사용·잔여 일수가 달라질 수 있어요.");
    if (prenatalStart === null && deadline >= start2026) notes.push("예정일을 입력하면 출산 전 사용 가능 시작일도 확인할 수 있어요.");
    if (reference < start2026 || ranges.some((range) => range.start < start2026)) {
      notes.push("2026-09-18 전에는 출산일부터 사용이 원칙이며, 출산일 또는 예정일을 포함한 구간은 출산 전에도 사용할 수 있었어요.");
    }
    result.innerHTML = `
      <p><strong>${projected ? "예상 사용 가능 기간" : "사용 가능 기간"}</strong>
        ${formatDay(lower)} ~ ${formatDay(deadline)}</p>
      <p><strong>사용 일수 ${used}일 · 남은 일수 ${20 - used}일</strong></p>
      ${ranges.length ? `<p>사용 구간 ${blocks}개 · 분할 ${blocks - 1}회</p><ul>${breakdown.join("")}</ul>` : ""}
      ${notes.map((note) => `<p>${note}</p>`).join("")}`;
    result.hidden = false;
    result.focus();

    // Keep only a page-local deduplication key. Never send user inputs or results to GA4.
    const key = JSON.stringify([projected, lower, deadline, used, blocks, ranges.map((range) => [range.start, range.end])]);
    if (!completed.has(key) && typeof window.gtag === "function") {
      completed.add(key);
      window.gtag("event", "paternity_leave_calculation_complete");
    }
  });
})();
