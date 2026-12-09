const STORAGE_KEYS = {
  ledgerEntries: "sweet-shop-pos:ledger-entries",
  employeeProfiles: "sweet-shop-pos:employee-profiles",
  attendance: "sweet-shop-pos:employee-attendance",
};

const ATTENDANCE_MARKS = {
  Present: { symbol: "&#10003;", style: "present" },
  "Half Day": { symbol: "&#189;", style: "half-day" },
  Absent: { symbol: "&#215;", style: "absent" },
  "Paid Leave": { symbol: "L", style: "paid-leave" },
};

const elements = {
  eyebrow: document.querySelector("#ledgerProfileEyebrow"),
  title: document.querySelector("#ledgerProfileTitle"),
  pdf: document.querySelector("#ledgerProfilePdf"),
  summary: document.querySelector("#ledgerProfileSummary"),
  searchField: document.querySelector("#ledgerProfileSearchField"),
  searchLabel: document.querySelector("#ledgerProfileSearchLabel"),
  search: document.querySelector("#ledgerProfileSearch"),
  names: document.querySelector("#ledgerProfileNames"),
  list: document.querySelector("#ledgerProfileList"),
  pdfDialog: document.querySelector("#ledgerPdfDialog"),
  pdfForm: document.querySelector("#ledgerPdfForm"),
  pdfCancel: document.querySelector("#ledgerPdfCancel"),
  pdfToday: document.querySelector("#ledgerPdfToday"),
  pdfFromDate: document.querySelector("#ledgerPdfFromDate"),
  pdfToDate: document.querySelector("#ledgerPdfToDate"),
};

const params = new URLSearchParams(window.location.search);
const partyType = params.get("type") === "Employee" ? "Employee" : "Vendor";
const partyName = params.get("name") || "";
const shouldPrint = params.get("print") === "1";
const state = {
  currentParty: null,
  entries: [],
  employeeProfiles: [],
  attendance: [],
  pdfPartyName: "",
};

initialize();

async function initialize() {
  bindEvents();
  const stored = await window.PosDb.loadMany({
    [STORAGE_KEYS.ledgerEntries]: [],
    [STORAGE_KEYS.employeeProfiles]: [],
    [STORAGE_KEYS.attendance]: [],
  });
  state.entries = stored[STORAGE_KEYS.ledgerEntries] || [];
  state.employeeProfiles = stored[STORAGE_KEYS.employeeProfiles] || [];
  state.attendance = stored[STORAGE_KEYS.attendance] || [];
  render();
}

function bindEvents() {
  elements.pdfForm.addEventListener("submit", (event) => {
    event.preventDefault();
    makeProfilePdfForDateRange();
  });
  elements.pdfToday.addEventListener("click", () => {
    const today = getCurrentDateValue();
    elements.pdfFromDate.value = today;
    elements.pdfToDate.value = today;
  });
  elements.pdfCancel.addEventListener("click", () => elements.pdfDialog.close());
  elements.pdfDialog.addEventListener("cancel", (event) => {
    if (elements.pdfForm.inert) event.preventDefault();
  });
}

function render() {
  const filtered = state.entries.filter((entry) => entry.partyType === partyType);
  const parties = getPartySummaries(filtered, state.attendance);
  elements.eyebrow.textContent = partyName ? `${partyType} Details` : `All ${partyType}s`;
  elements.title.textContent = partyName || `All ${partyType}s`;
  elements.pdf.hidden = !partyName;
  elements.pdf.onclick = () => openPdfDialog(partyName);

  if (partyName) {
    renderPartyDetail(parties.filter((party) => normalizeName(party.name) === normalizeName(partyName)));
    if (shouldPrint) {
      setTimeout(() => openPdfDialog(partyName), 250);
    }
    return;
  }

  renderPartyList(parties);
}

function renderPartyList(parties) {
  const totalBalance = parties.reduce((sum, party) => sum + party.balance, 0);
  elements.summary.innerHTML = `
    <article class="stat-card">
      <span>${partyType}s</span>
      <strong>${parties.length}</strong>
    </article>
    <article class="stat-card">
      <span>Total Balance</span>
      <strong>${formatLedgerBalance(totalBalance, formatCurrency)}</strong>
    </article>
  `;

  elements.searchLabel.textContent = `Search ${partyType.toLowerCase()}s by name`;
  elements.names.innerHTML = parties
    .map((party) => String(party.name ?? "").trim())
    .filter(Boolean)
    .sort((left, right) => left.localeCompare(right))
    .map((name) => `<option value="${escapeHtml(name)}"></option>`)
    .join("");
  elements.searchField.hidden = false;
  const updateResults = () => renderPartyCards(parties, normalizeName(elements.search.value));
  elements.search.oninput = updateResults;
  updateResults();
}

function renderPartyCards(parties, query) {
  const matches = query ? parties.filter((party) => normalizeName(party.name).includes(query)) : parties;
  if (!matches.length) {
    elements.list.innerHTML = query
      ? `<div class="empty-state">No ${partyType.toLowerCase()} names match your search.</div>`
      : `<div class="empty-state">No ${partyType.toLowerCase()} profiles found.</div>`;
    return;
  }

  elements.list.innerHTML = matches
    .map(
      (party) => `
        <article class="ledger-party-card">
          <div class="ledger-party-card__header">
            <div>
              <span class="product-tag">${escapeHtml(partyType)}</span>
              <h2>${escapeHtml(party.name)}</h2>
            </div>
            <div class="ledger-party-metric">
              ${partyType === "Employee" ? "<span>Total Balance</span>" : ""}
              <strong class="${party.balance >= 0 ? "text-success" : "text-danger"}">${formatLedgerBalance(party.balance, formatCurrency)}</strong>
            </div>
          </div>
          <div class="item-detail-grid">
            <div class="item-detail-field">
              <span>Entries</span>
              <strong>${getPartyEntryCount(party)}</strong>
            </div>
            <div class="item-detail-field">
              <span>Debit / Paid</span>
              <strong>${formatCurrency(party.debit)}</strong>
            </div>
            <div class="item-detail-field">
              <span>Credit / Payable</span>
              <strong>${formatCurrency(party.credit)}</strong>
            </div>
            ${partyType === "Vendor" ? `<div class="item-detail-field">
              <span>Balance</span>
              <strong>${formatLedgerBalance(party.balance, formatCurrency)}</strong>
            </div>` : ""}
            ${renderEmployeeListStats(party)}
          </div>
          <div class="ledger-party-actions">
            <a class="button transfer-link" href="ledger-parties.html?type=${encodeURIComponent(partyType)}&name=${encodeURIComponent(party.name)}">Open Profile</a>
            <button class="ghost-button transfer-link" type="button" data-pdf-party="${escapeHtml(party.name)}">Make PDF</button>
          </div>
        </article>
      `
    )
    .join("");

  elements.list.querySelectorAll("[data-pdf-party]").forEach((button) => {
    button.addEventListener("click", () => openPdfDialog(button.dataset.pdfParty));
  });
}

function renderPartyDetail(parties) {
  const party = parties[0];
  if (!party) {
    state.currentParty = null;
    elements.summary.innerHTML = "";
    elements.list.innerHTML = `<div class="empty-state">No entries found for this profile.</div>`;
    return;
  }
  state.currentParty = party;
  const isEmployee = partyType === "Employee";
  const ledgerTable = `
    <div class="report-table-wrap">
      <table class="report-table"${isEmployee ? ' aria-labelledby="profileLedgerMonth"' : ""}>
        <thead>
          <tr>
            <th>Date</th>
            <th>Entry</th>
            <th>Amount</th>
            <th>Notes</th>
            <th>Added By</th>
            ${isEmployee ? "" : '<th scope="col">Balance</th>'}
          </tr>
        </thead>
        <tbody id="profileLedgerRows"></tbody>
      </table>
    </div>
  `;

  elements.list.innerHTML = `
    <article class="ledger-party-card ledger-party-card--wide">
      <div class="ledger-party-card__header">
        <div>
          <span class="product-tag">${escapeHtml(partyType)}</span>
          <h2>${escapeHtml(party.name)}</h2>
        </div>
        ${isEmployee ? `
          <div class="ledger-party-metric" aria-live="polite" aria-atomic="true">
            <span>Work Earnings This Month</span>
            <strong id="profileWorkEarnings"></strong>
            <span id="profileWorkedDays"></span>
          </div>
        ` : `<strong class="${party.balance >= 0 ? "text-success" : "text-danger"}">${formatLedgerBalance(party.balance, formatCurrency)}</strong>`}
      </div>
      ${isEmployee ? `
        <section class="attendance-calendar" aria-labelledby="attendanceCalendarTitle"></section>
        <details class="employee-ledger-panel">
          <summary class="ghost-button">Ledger Entries</summary>
          <div class="employee-ledger-panel__body">
            <h2 id="profileLedgerMonth" class="profile-ledger-month"></h2>
            ${ledgerTable}
            <div class="summary-row">
              <strong>Total Ledger Amount</strong>
              <strong id="profileLedgerAmount" aria-live="polite"></strong>
            </div>
          </div>
        </details>
      ` : `
        ${renderProfileDateFilter("vendorLedgerDateFilter", "Filter vendor entries by date")}
        ${ledgerTable}
      `}
    </article>
  `;

  const rows = elements.list.querySelector("#profileLedgerRows");
  if (!isEmployee) {
    renderProfileSummary(party);
    const filters = elements.list.querySelector("#vendorLedgerDateFilter");
    const renderRows = (dateRange = {}) => {
      rows.innerHTML = renderProfileLedgerRows(party.entries, {
        ...dateRange,
        emptyMessage: "No ledger entries in this date range.",
      });
    };
    bindProfileDateFilter(filters, renderRows);
    renderRows();
    return;
  }

  const calendar = elements.list.querySelector(".attendance-calendar");
  const ledgerHeading = elements.list.querySelector("#profileLedgerMonth");
  const ledgerAmount = elements.list.querySelector("#profileLedgerAmount");
  const workEarnings = elements.list.querySelector("#profileWorkEarnings");
  const workedDays = elements.list.querySelector("#profileWorkedDays");
  const profile = getEmployeeProfileByName(party.name) || { name: party.name };
  mountAttendanceCalendar(calendar, party.attendanceEntries, (monthKey, monthLabel, attendance) => {
    const entries = party.entries.filter((entry) => getEntryDay(entry.createdAt).slice(0, 7) === monthKey);
    const [monthlyParty] = getPartySummaries(entries, attendance, [profile]);
    const days = monthlyParty.presentCount + monthlyParty.halfDayCount / 2;
    const earnings = attendance
      .filter((entry) => entry.status === "Present" || entry.status === "Half Day")
      .reduce((total, entry) => total + Number(entry.salaryAmount || 0), 0);
    renderProfileSummary(monthlyParty, party.balance);
    workEarnings.textContent = formatCurrency(earnings);
    workedDays.textContent = `${formatNumber(days)} ${days === 1 ? "day" : "days"} worked`;
    ledgerHeading.textContent = `Ledger Entries: ${monthLabel}`;
    rows.innerHTML = renderProfileLedgerRows(entries, { emptyMessage: "No ledger entries this month." });
    ledgerAmount.textContent = formatCurrency(monthlyParty.debit + monthlyParty.credit);
  });
}

function renderProfileSummary(party, totalBalance = party.balance) {
  const stats = [["Ledger Entries", formatNumber(party.entries.length)]];
  if (partyType === "Employee") {
    stats.unshift(["Total Balance", formatLedgerBalance(totalBalance, formatCurrency)]);
    stats.push(
      ["Total Present", formatNumber(party.presentCount)],
      ["Half Days", formatNumber(party.halfDayCount)],
      ["Absent / Paid Leave", `${formatNumber(party.absentCount)} / ${formatNumber(party.paidLeaveCount)}`],
      ["Profile Daily Salary", formatCurrency(party.dailySalary)],
      ["Salary Payable This Month", formatCurrency(party.salaryPayable)]
    );
  }
  stats.push(
    ["Debit / Paid", formatCurrency(party.debit)],
    ["Credit / Payable", formatCurrency(party.credit)],
    [partyType === "Employee" ? "Net for Month" : "Balance", formatLedgerBalance(party.balance, formatCurrency)]
  );
  elements.summary.innerHTML = stats.map(([label, value]) => `
    <article class="stat-card">
      <span>${label}</span>
      <strong>${value}</strong>
    </article>
  `).join("");
}

function renderProfileDateFilter(id, label) {
  return `
    <form id="${id}" class="profile-date-filter" aria-label="${label}">
      <label>From Date <input type="date" name="fromDate" /></label>
      <label>To Date <input type="date" name="toDate" /></label>
      <button class="button" type="submit">Apply Filter</button>
      <button class="ghost-button" type="reset">Clear</button>
    </form>
  `;
}

function bindProfileDateFilter(form, onChange) {
  const from = form.elements.namedItem("fromDate");
  const to = form.elements.namedItem("toDate");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (from.value && to.value && from.value > to.value) {
      [from.value, to.value] = [to.value, from.value];
    }
    onChange({ fromDate: from.value, toDate: to.value });
  });
  form.addEventListener("reset", () => onChange({}));
}

function isDayInProfileRange(day, { fromDate, toDate }) {
  return Boolean(day) && (!fromDate || day >= fromDate) && (!toDate || day <= toDate);
}

function renderProfileLedgerRows(entries, { emptyMessage, ...dateRange } = {}) {
  const showBalance = partyType === "Vendor";
  const rows = [];
  let balanceInPaise = 0;
  // Calculate from the oldest entry while keeping the newest row at the top.
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (showBalance) {
      const amountInPaise = Math.round(Number(entry.amount || 0) * 100);
      balanceInPaise += entry.entryType === "Debit" ? -amountInPaise : amountInPaise;
    }
    if ((dateRange.fromDate || dateRange.toDate) && !isDayInProfileRange(getEntryDay(entry.createdAt), dateRange)) {
      continue;
    }
    rows.push(`
      <tr>
        <td>${formatDateTime(entry.createdAt)}</td>
        <td>${escapeHtml(entry.entryType)}</td>
        <td>${formatCurrency(entry.amount)}</td>
        <td>${escapeHtml(entry.notes || "-")}</td>
        <td>${escapeHtml(entry.createdBy || "Admin")}</td>
        ${showBalance ? `<td>${formatLedgerBalance(balanceInPaise / 100, formatCurrency)}</td>` : ""}
      </tr>
    `);
  }
  if (!rows.length && emptyMessage) {
    return `<tr><td colspan="${showBalance ? 6 : 5}" class="muted">${emptyMessage}</td></tr>`;
  }
  return rows.reverse().join("");
}

function mountAttendanceCalendar(calendar, entries, onMonthChange) {
  const attendanceByDay = new Map();
  for (const entry of entries) {
    const day = getEntryDay(entry.createdAt);
    if (day && Object.hasOwn(ATTENDANCE_MARKS, entry.status) && !attendanceByDay.has(day)) {
      attendanceByDay.set(day, entry);
    }
  }

  calendar.innerHTML = `
    <div class="attendance-calendar__header">
      <h2 id="attendanceCalendarTitle">Attendance Calendar</h2>
      <div class="attendance-calendar__navigation">
        <button type="button" class="ghost-button" data-calendar-month="-1" aria-label="Previous month" title="Previous month">&#8249;</button>
        <strong id="attendanceCalendarMonth" aria-live="polite"></strong>
        <button type="button" class="ghost-button" data-calendar-month="1" aria-label="Next month" title="Next month">&#8250;</button>
      </div>
    </div>
    ${renderProfileDateFilter("attendanceDateFilter", "Filter attendance by date")}
    <p id="attendanceDateFilterEmpty" class="muted" role="status" hidden>No attendance recorded for these dates in this month.</p>
    <table class="attendance-calendar__table" aria-labelledby="attendanceCalendarTitle attendanceCalendarMonth">
      <thead><tr>${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => `<th scope="col">${day}</th>`).join("")}</tr></thead>
      <tbody></tbody>
    </table>
    <ul class="attendance-calendar__legend">
      ${Object.entries(ATTENDANCE_MARKS).map(([status, { symbol, style }]) => `
        <li><strong class="attendance-calendar__mark ${style}" aria-hidden="true">${symbol}</strong> ${status}</li>
      `).join("")}
    </ul>
  `;

  const today = new Date();
  const latestDay = [...attendanceByDay.keys()].sort().at(-1);
  const latestAttendance = latestDay ? new Date(`${latestDay}T12:00:00`) : today;
  const initialDate = Number.isNaN(latestAttendance.getTime()) ? today : latestAttendance;
  let month = new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  let dateRange = {};
  const heading = calendar.querySelector("#attendanceCalendarMonth");
  const days = calendar.querySelector("tbody");
  const emptyRange = calendar.querySelector("#attendanceDateFilterEmpty");
  const navigation = calendar.querySelectorAll("[data-calendar-month]");
  const [previous, next] = navigation;
  const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });
  const renderMonth = () => {
    const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
    const monthLabel = monthFormat.format(month);
    const attendance = [...attendanceByDay]
      .filter(([day]) => day.slice(0, 7) === monthKey)
      .map(([, entry]) => entry);
    heading.textContent = monthLabel;
    days.innerHTML = buildAttendanceWeeks(month, monthKey, today, attendanceByDay, dateRange);
    emptyRange.hidden = !(dateRange.fromDate || dateRange.toDate)
      || attendance.some((entry) => isDayInProfileRange(getEntryDay(entry.createdAt), dateRange));
    previous.disabled = Boolean(dateRange.fromDate && monthKey <= dateRange.fromDate.slice(0, 7));
    next.disabled = Boolean(dateRange.toDate && monthKey >= dateRange.toDate.slice(0, 7));
    onMonthChange(monthKey, monthLabel, attendance);
  };
  navigation.forEach((button) => {
    button.addEventListener("click", () => {
      month = new Date(month.getFullYear(), month.getMonth() + Number(button.dataset.calendarMonth), 1);
      renderMonth();
    });
  });
  bindProfileDateFilter(calendar.querySelector("#attendanceDateFilter"), (range) => {
    dateRange = range;
    const date = range.fromDate || range.toDate;
    if (date) {
      month = new Date(`${date.slice(0, 7)}-01T00:00:00`);
    }
    renderMonth();
  });
  renderMonth();
}

function buildAttendanceWeeks(month, monthKey, today, attendanceByDay, dateRange) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = month.getDay();
  const isCurrentMonth = year === today.getFullYear() && monthIndex === today.getMonth();
  const rows = [];
  for (let week = 0; week < firstWeekday + daysInMonth; week += 7) {
    const cells = Array.from({ length: 7 }, (_, weekday) => {
      const day = week + weekday - firstWeekday + 1;
      if (day < 1 || day > daysInMonth) {
        return '<td class="attendance-calendar__empty" aria-hidden="true"></td>';
      }
      const date = `${monthKey}-${String(day).padStart(2, "0")}`;
      if (!isDayInProfileRange(date, dateRange)) {
        return `<td class="attendance-calendar__out-of-range"><time datetime="${date}">${day}</time></td>`;
      }
      const status = attendanceByDay.get(date)?.status;
      const mark = ATTENDANCE_MARKS[status];
      const isToday = isCurrentMonth && day === today.getDate();
      return `<td${mark ? ` class="${mark.style}" title="${status}"` : ""}>
        <time datetime="${date}"${isToday ? ' aria-current="date"' : ""}>${day}</time>
        ${mark ? `<strong class="attendance-calendar__mark" role="img" aria-label="${status}">${mark.symbol}</strong>` : ""}
      </td>`;
    });
    rows.push(`<tr>${cells.join("")}</tr>`);
  }
  return rows.join("");
}

function getEntryDay(value) {
  if (!value) {
    return "";
  }
  // Ledger and attendance entries are saved against a calendar day.
  const storedDay = String(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (storedDay) {
    return storedDay;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function renderEmployeeListStats(party) {
  if (partyType !== "Employee") {
    return "";
  }
  return `
    <div class="item-detail-field">
      <span>Daily Salary</span>
      <strong>${formatCurrency(party.dailySalary)}</strong>
    </div>
    <div class="item-detail-field">
      <span>Salary Payable</span>
      <strong>${formatCurrency(party.salaryPayable)}</strong>
    </div>
    <div class="item-detail-field">
      <span>Attendance</span>
      <strong>${formatNumber(party.presentDays)} / ${party.attendanceEntries.length}</strong>
    </div>
    <div class="item-detail-field">
      <span>Present</span>
      <strong>${formatNumber(party.presentCount)}</strong>
    </div>
    <div class="item-detail-field">
      <span>Half Day</span>
      <strong>${formatNumber(party.halfDayCount)}</strong>
    </div>
    <div class="item-detail-field">
      <span>Absent</span>
      <strong>${formatNumber(party.absentCount)}</strong>
    </div>
    <div class="item-detail-field">
      <span>Paid Leave</span>
      <strong>${formatNumber(party.paidLeaveCount)}</strong>
    </div>
  `;
}

function openPdfDialog(name) {
  state.pdfPartyName = name;
  const today = getCurrentDateValue();
  elements.pdfFromDate.value = today;
  elements.pdfToDate.value = today;
  elements.pdfDialog.showModal();
}

async function makeProfilePdfForDateRange() {
  const button = elements.pdfForm.querySelector('[type="submit"]');
  if (button.disabled) return;
  let fromDate = elements.pdfFromDate.value || getCurrentDateValue();
  let toDate = elements.pdfToDate.value || fromDate;
  if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate];

  const name = normalizeName(state.pdfPartyName);
  const ledger = state.entries.filter((entry) => entry.partyType === partyType && normalizeName(entry.partyName) === name);
  const isEmployee = partyType === "Employee";
  const attendance = isEmployee ? state.attendance.filter((entry) => normalizeName(entry.employeeName) === name) : [];
  const profile = isEmployee ? getEmployeeProfileByName(state.pdfPartyName) : null;
  if (!ledger.length && !attendance.length && !profile) {
    window.alert("No profile data found for PDF.");
    return;
  }

  button.disabled = true;
  button.textContent = "Making PDF...";
  elements.pdfForm.inert = true;
  try {
    await document.fonts.ready;
    const report = buildProfileStatement(ledger, attendance, { fromDate, toDate }, isEmployee);
    const { pdf } = await window.buildA4TableReport(report);
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sanitizeFilename(partyType)}-${sanitizeFilename(state.pdfPartyName)}-${fromDate}-to-${toDate}-Ledger.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    elements.pdfDialog.close();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error("Ledger PDF generation failed", error);
    window.alert("Could not make the ledger PDF.");
  } finally {
    elements.pdfForm.inert = false;
    button.disabled = false;
    button.textContent = "Make PDF";
  }
}

function buildProfileStatement(ledger, attendance, range, isEmployee) {
  const paise = (amount) => Math.round(Number(amount || 0) * 100);
  const money = (amount) => formatCurrency(amount / 100);
  const balanceText = (amount) => formatLedgerBalance(amount / 100, formatCurrency);
  const ledgerAmount = (entry) => paise(entry.amount) * (entry.entryType === "Debit" ? -1 : 1);
  const opening = ledger.filter((entry) => {
    const day = getEntryDay(entry.createdAt);
    return day && day < range.fromDate;
  }).reduce((sum, entry) => sum + ledgerAmount(entry), 0);
  const byDate = (a, b) => new Date(a.createdAt) - new Date(b.createdAt);
  const matches = (entry) => isDayInProfileRange(getEntryDay(entry.createdAt), range);
  const entries = ledger.filter(matches).sort(byDate);
  const days = attendance.filter(matches).sort(byDate);
  const debit = entries.filter(({ entryType }) => entryType === "Debit").reduce((sum, entry) => sum + paise(entry.amount), 0);
  const credit = entries.filter(({ entryType }) => entryType !== "Debit").reduce((sum, entry) => sum + paise(entry.amount), 0);
  const salary = days.reduce((sum, entry) => sum + paise(entry.salaryAmount), 0);
  const closing = opening + credit - debit;
  let runningBalance = opening;
  const columns = [["Date / Time", 108], ["Debit / Paid", 92, true], ["Credit / Payable", 100, true],
    ["Notes", isEmployee ? 289 : 181], ["Added By", 109]];
  if (!isEmployee) columns.push(["Running Balance", 108, true]);
  const rows = entries.map((entry) => {
    runningBalance += ledgerAmount(entry);
    const isDebit = entry.entryType === "Debit";
    const amount = money(paise(entry.amount));
    const row = [statementEntryTime(entry.createdAt), isDebit ? amount : "-", isDebit ? "-" : amount, entry.notes || "-", entry.createdBy || "Not recorded"];
    if (!isEmployee) row.push(balanceText(runningBalance));
    return row;
  });
  const sections = [{
    title: "Ledger Entries", note: `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`,
    columns, rows, total: ["Period totals", money(debit), money(credit), "", "", ...(!isEmployee ? [balanceText(closing)] : [])],
  }];
  if (isEmployee) {
    const count = (status) => days.filter((entry) => entry.status === status).length;
    sections.push({
      title: "Attendance and Salary", note: `Present ${count('Present')} | Half ${count('Half Day')} | Absent ${count('Absent')} | Leave ${count('Paid Leave')}`,
      columns: [["Date / Time", 108], ["Status", 76], ["Daily Rate", 88, true], ["Salary", 88, true], ["Notes", 229], ["Added By", 109]],
      rows: days.map((entry) => [statementEntryTime(entry.createdAt), entry.status, money(paise(entry.dailySalary)), money(paise(entry.salaryAmount)),
        entry.notes || "-", entry.createdBy || "Not recorded"]),
      total: ["Total salary", "", "", money(salary), "", ""],
    });
  }
  const stats = isEmployee
    ? [["DEBIT / PAID", money(debit)], ["CREDIT / PAYABLE", money(credit)], ["SALARY PAYABLE", money(salary)],
      ["NET FOR PERIOD", balanceText(credit + salary - debit)]]
    : [["OPENING BALANCE", balanceText(opening)], ["DEBIT / PAID", money(debit)], ["CREDIT / PAYABLE", money(credit)],
      ["CLOSING BALANCE", balanceText(closing)]];
  return {
    title: `${partyType} Ledger`,
    subtitle: `Account: ${state.pdfPartyName}`,
    date: `${statementDate(range.fromDate)} to ${statementDate(range.toDate)}`,
    dateCaption: "Statement period (inclusive)", stats, sections,
    footer: isEmployee ? "Period net includes attendance salary and ledger entries." : "Running balance includes entries before the selected period.",
  };
}

function statementDate(isoDay) {
  const [year, month, day] = isoDay.split("-");
  return [day, month, year].join("/");
}

function statementEntryTime(value) {
  const day = getEntryDay(value);
  if (!day) return "-";
  const clock = String(value).match(/T(\d\d:\d\d)/)?.[1];
  return clock ? statementDate(day) + " " + clock : statementDate(day);
}

function sanitizeFilename(value) {
  return String(value || "Ledger").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "Ledger";
}

function getPartySummaries(entries, attendanceEntries = [], profiles = state.employeeProfiles) {
  const parties = new Map();
  if (partyType === "Employee") {
    profiles.forEach((profile) => {
      ensureParty(parties, profile.name, profile);
    });
  }
  entries.forEach((entry) => {
    const party = ensureParty(parties, entry.partyName);
    const amount = Number(entry.amount || 0);
    if (entry.entryType === "Debit") {
      party.debit += amount;
    } else {
      party.credit += amount;
    }
    party.entries.push(entry);
  });
  if (partyType === "Employee") {
    attendanceEntries.forEach((entry) => {
      const party = ensureParty(parties, entry.employeeName, getEmployeeProfileByName(entry.employeeName));
      const salaryAmount = Number(entry.salaryAmount || 0);
      party.salaryPayable += salaryAmount;
      if (entry.status === "Present") {
        party.presentCount += 1;
        party.presentDays += 1;
      } else if (entry.status === "Paid Leave") {
        party.paidLeaveCount += 1;
        party.presentDays += 1;
      } else if (entry.status === "Half Day") {
        party.halfDayCount += 1;
        party.presentDays += 0.5;
      } else if (entry.status === "Absent") {
        party.absentCount += 1;
      }
      party.attendanceEntries.push(entry);
    });
  }
  parties.forEach((party) => {
    party.balance = party.credit + party.salaryPayable - party.debit;
    party.entries.sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
    party.attendanceEntries.sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  });
  return [...parties.values()].sort((left, right) => Math.abs(right.balance) - Math.abs(left.balance));
}

function ensureParty(parties, name, profile = null) {
  const key = normalizeName(name);
  if (!parties.has(key)) {
    parties.set(key, {
      name,
      debit: 0,
      credit: 0,
      salaryPayable: 0,
      dailySalary: 0,
      presentDays: 0,
      presentCount: 0,
      halfDayCount: 0,
      absentCount: 0,
      paidLeaveCount: 0,
      balance: 0,
      entries: [],
      attendanceEntries: [],
    });
  }
  const party = parties.get(key);
  if (profile) {
    party.name = profile.name || party.name;
    party.dailySalary = Number(profile.dailySalary || party.dailySalary || 0);
    party.profileNotes = profile.notes || party.profileNotes || "";
  }
  return party;
}

function getEmployeeProfileByName(name) {
  return state.employeeProfiles.find((profile) => normalizeName(profile.name) === normalizeName(name)) || null;
}

function getPartyEntryCount(party) {
  return party.entries.length + (partyType === "Employee" ? party.attendanceEntries.length : 0);
}

function normalizeName(value) {
  return String(value || "").trim().toLowerCase();
}

function getCurrentDateValue() {
  return new Date().toISOString().slice(0, 10);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString("en-IN") : "-";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
