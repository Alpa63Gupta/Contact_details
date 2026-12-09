const STORAGE_KEYS = {
  products: "sweet-shop-pos:products",
  orders: "sweet-shop-pos:orders",
  expenses: "sweet-shop-pos:expenses",
  session: "sweet-shop-pos:session",
  pendingTransfers: "sweet-shop-pos:pending-transfers",
  transferHistory: "sweet-shop-pos:transfer-history",
  search: "sweet-shop-pos:search",
  activeCategory: "sweet-shop-pos:active-category",
  posSidebarCollapsed: "sweet-shop-pos:pos-sidebar-collapsed",
  theme: "sweet-shop-pos:theme",
};

const GST_RATE = 5;
const GST_HALF_RATE = GST_RATE / 2;
const OWNER_BILL_TIME_ZONE = "Asia/Kolkata";
const ownerBillDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: OWNER_BILL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const seedProducts = [
  { id: crypto.randomUUID(), name: "Kaju Katli", hindiName: "à¤•à¤¾à¤œà¥‚ à¤•à¤¤à¤²à¥€", category: "Sweets", tokenDepartment: "Sweets Counter", unit: "kg", price: 920, stock: 18, minStock: 5 },
  { id: crypto.randomUUID(), name: "Gulab Jamun", hindiName: "à¤—à¥à¤²à¤¾à¤¬ à¤œà¤¾à¤®à¥à¤¨", category: "Sweets", tokenDepartment: "Sweets Counter", unit: "kg", price: 380, stock: 24, minStock: 5 },
  { id: crypto.randomUUID(), name: "Rasgulla Tin", hindiName: "à¤°à¤¸à¤—à¥à¤²à¥à¤²à¤¾ à¤Ÿà¤¿à¤¨", category: "Gift Packs", tokenDepartment: "Packing Counter", unit: "box", price: 210, stock: 30, minStock: 5 },
  { id: crypto.randomUUID(), name: "Motichoor Ladoo", hindiName: "à¤®à¥‹à¤¤à¥€à¤šà¥‚à¤° à¤²à¤¡à¥à¤¡à¥‚", category: "Sweets", tokenDepartment: "Sweets Counter", unit: "kg", price: 460, stock: 16, minStock: 5 },
  { id: crypto.randomUUID(), name: "Samosa", hindiName: "à¤¸à¤®à¥‹à¤¸à¤¾", category: "Snacks", tokenDepartment: "Snacks Counter", unit: "piece", price: 18, stock: 160, minStock: 20 },
  { id: crypto.randomUUID(), name: "Dry Fruit Box", hindiName: "à¤¡à¥à¤°à¤¾à¤ˆ à¤«à¥à¤°à¥‚à¤Ÿ à¤¬à¥‰à¤•à¥à¤¸", category: "Gift Packs", tokenDepartment: "Packing Counter", unit: "box", price: 650, stock: 12, minStock: 4 },
];

const state = {
  products: [...seedProducts],
  orders: [],
  expenses: [],
  pendingTransfers: [],
  transferHistory: [],
  stockTransferCatalog: null,
  editingStockTransfer: null,
  stockTransferBusy: false,
  outlets: [],
  outletUpdatePending: false,
  activeOutletId: window.PosDb?.getActiveOutletId?.() || "main",
  cart: [],
  heldBills: [],
  operatorId: null,
  billDraftBusy: false,
  search: "",
  activeCategory: "All",
  pendingProductId: null,
  orderService: null,
  productPhotoFallbacks: null,
  role: null,
  customerName: "",
  discount: "0",
  taxRate: "0",
  salePending: false,
  recentOrdersDateFilter: new Date().toISOString().slice(0, 10),
  adminDateFilter: new Date().toISOString().slice(0, 10),
  ownerDateFilter: new Date().toISOString().slice(0, 10),
  ownerBillDate: "",
  editingOrderInvoiceId: null,
  editingOrderRevision: null,
  ownerBillBusy: false,
  ownerEmployees: [],
  editingEmployeeUsername: null,
  activeReceiptOrder: null,
  allowTokenPrint: true,
  printBusy: false,
  usedPrints: new Set(),
  currentView: "login",
  serverInfo: null,
  posSidebarCollapsed: false,
  ownerActiveSection: "snapshot",
  theme: window.localStorage.getItem("sweet-shop-pos:theme") || "light",
};

const elements = {
  loginScreen: document.querySelector("#loginScreen"),
  loginMessage: document.querySelector("#loginMessage"),
  cashierLoginForm: document.querySelector("#cashierLoginForm"),
  cashierLoginId: document.querySelector("#cashierLoginId"),
  adminLoginId: document.querySelector("#adminLoginId"),
  warehouseLoginId: document.querySelector("#warehouseLoginId"),
  ownerPassword: document.querySelector("#ownerPassword"),
  adminPassword: document.querySelector("#adminPassword"),
  cashierPassword: document.querySelector("#cashierPassword"),
  cashierOutletSelect: document.querySelector("#cashierOutletSelect"),
  warehouseLoginForm: document.querySelector("#warehouseLoginForm"),
  warehousePassword: document.querySelector("#warehousePassword"),
  loginOwner: document.querySelector("#loginOwner"),
  loginAdmin: document.querySelector("#loginAdmin"),
  logoutButton: document.querySelector("#logoutButton"),
  userRole: document.querySelector("#userRole"),
  posOutletName: document.querySelector("#posOutletName"),
  compactPosOutlet: document.querySelector("#compactPosOutlet"),
  compactBillCount: document.querySelector("#compactBillCount"),
  posBackDashboard: document.querySelector("#posBackDashboard"),
  appLayout: document.querySelector("#appLayout"),
  adminLayout: document.querySelector("#adminLayout"),
  ownerLayout: document.querySelector("#ownerLayout"),
  adminLogoutButton: document.querySelector("#adminLogoutButton"),
  ownerLogoutButton: document.querySelector("#ownerLogoutButton"),
  adminStockChecking: document.querySelector("#adminStockChecking"),
  adminLowStock: document.querySelector("#adminLowStock"),
  adminStockTransfer: document.querySelector("#adminStockTransfer"),
  adminLedger: document.querySelector("#adminLedger"),
  adminBackup: document.querySelector("#adminBackup"),
  adminRestore: document.querySelector("#adminRestore"),
  adminRestoreFile: document.querySelector("#adminRestoreFile"),
  adminOutletSelect: document.querySelector("#adminOutletSelect"),
  adminOutletName: document.querySelector("#adminOutletName"),
  adminAddOutlet: document.querySelector("#adminAddOutlet"),
  adminDateFilter: document.querySelector("#adminDateFilter"),
  adminOrders: document.querySelector("#adminOrders"),
  ownerViewPos: document.querySelector("#ownerViewPos"),
  ownerManageItems: document.querySelector("#ownerManageItems"),
  ownerEmployeesButton: document.querySelector("#ownerEmployeesButton"),
  ownerLowStock: document.querySelector("#ownerLowStock"),
  ownerStockTransfer: document.querySelector("#ownerStockTransfer"),
  ownerExpense: document.querySelector("#ownerExpense"),
  ownerStockHistory: document.querySelector("#ownerStockHistory"),
  ownerReports: document.querySelector("#ownerReports"),
  ownerLedger: document.querySelector("#ownerLedger"),
  ownerTodayGlance: document.querySelector("#ownerTodayGlance"),
  ownerDailyBills: document.querySelector("#ownerDailyBills"),
  ownerProfitLoss: document.querySelector("#ownerProfitLoss"),
  ownerBillDate: document.querySelector("#ownerBillDate"),
  ownerBillsToday: document.querySelector("#ownerBillsToday"),
  ownerBillCount: document.querySelector("#ownerBillCount"),
  ownerTodayReport: document.querySelector("#ownerTodayReport"),
  ownerBackup: document.querySelector("#ownerBackup"),
  ownerRestore: document.querySelector("#ownerRestore"),
  ownerRestoreFile: document.querySelector("#ownerRestoreFile"),
  ownerOutletSelect: document.querySelector("#ownerOutletSelect"),
  ownerOutletName: document.querySelector("#ownerOutletName"),
  ownerAddOutlet: document.querySelector("#ownerAddOutlet"),
  ownerRenameOutlet: document.querySelector("#ownerRenameOutlet"),
  ownerDeleteOutlet: document.querySelector("#ownerDeleteOutlet"),
  outletEditDialog: document.querySelector("#outletEditDialog"),
  outletEditForm: document.querySelector("#outletEditForm"),
  outletEditName: document.querySelector("#outletEditName"),
  cancelOutletEdit: document.querySelector("#cancelOutletEdit"),
  saveOutletEdit: document.querySelector("#saveOutletEdit"),
  posNavRecentOrders: document.querySelector("#posNavRecentOrders"),
  posLowStock: document.querySelector("#posLowStock"),
  posExpense: document.querySelector("#posExpense"),
  posStockTransfer: document.querySelector("#posStockTransfer"),
  posStockReceiveHistory: document.querySelector("#posStockReceiveHistory"),
  posStockTransferCount: document.querySelector("#posStockTransferCount"),
  ownerDateFilter: document.querySelector("#ownerDateFilter"),
  ownerStats: document.querySelector("#ownerStats"),
  ownerPayments: document.querySelector("#ownerPayments"),
  ownerTransfers: document.querySelector("#ownerTransfers"),
  ownerEmployeeForm: document.querySelector("#ownerEmployeeForm"),
  ownerEmployeeName: document.querySelector("#ownerEmployeeName"),
  ownerEmployeeAccess: document.querySelector("#ownerEmployeeAccess"),
  ownerEmployeeOutlet: document.querySelector("#ownerEmployeeOutlet"),
  ownerEmployeeOutletField: document.querySelector("#ownerEmployeeOutletField"),
  ownerEmployeePassword: document.querySelector("#ownerEmployeePassword"),
  ownerEmployeeUsername: document.querySelector("#ownerEmployeeUsername"),
  ownerEmployeeSubmit: document.querySelector("#ownerEmployeeSubmit"),
  ownerEmployeeCancelEdit: document.querySelector("#ownerEmployeeCancelEdit"),
  ownerEmployees: document.querySelector("#ownerEmployees"),
  ownerReportSummary: document.querySelector("#ownerReportSummary"),
  ownerTopItems: document.querySelector("#ownerTopItems"),
  ownerItemReport: document.querySelector("#ownerItemReport"),
  ownerReportsSection: document.querySelector("#ownerReportsSection"),
  ownerOrders: document.querySelector("#ownerOrders"),
  serverInfo: document.querySelector("#serverInfo"),
  ownerServerInfo: document.querySelector("#ownerServerInfo"),
  recentOrdersPanel: document.querySelector("#recentOrdersPanel"),
  searchInput: document.querySelector("#searchInput"),
  posSidebarToggle: document.querySelector("#posSidebarToggle"),
  categoryFilters: document.querySelector("#categoryFilters"),
  catalogScroll: document.querySelector("#catalogScroll"),
  catalog: document.querySelector("#catalog"),
  cartItems: document.querySelector("#cartItems"),
  orderServiceDialog: document.querySelector("#orderServiceDialog"),
  cancelOrderService: document.querySelector("#cancelOrderService"),
  selectTakeaway: document.querySelector("#selectTakeaway"),
  selectDineIn: document.querySelector("#selectDineIn"),
  dineInForm: document.querySelector("#dineInForm"),
  dineInTag: document.querySelector("#dineInTag"),
  dineInItems: document.querySelector("#dineInItems"),
  selectAllDineInItems: document.querySelector("#selectAllDineInItems"),
  dineInItemsError: document.querySelector("#dineInItemsError"),
  discount: document.querySelector("#discount"),
  taxRate: document.querySelector("#taxRate"),
  paymentDialog: document.querySelector("#paymentDialog"),
  paymentForm: document.querySelector("#paymentForm"),
  paymentOrderService: document.querySelector("#paymentOrderService"),
  paymentTotal: document.querySelector("#paymentTotal"),
  confirmPayment: document.querySelector("#confirmPayment"),
  cancelPayment: document.querySelector("#cancelPayment"),
  paymentModes: document.querySelector("#paymentModes"),
  splitPaymentSection: document.querySelector("#splitPaymentSection"),
  splitCash: document.querySelector("#splitCash"),
  splitCard: document.querySelector("#splitCard"),
  splitUpi: document.querySelector("#splitUpi"),
  splitCredit: document.querySelector("#splitCredit"),
  splitPaymentSummary: document.querySelector("#splitPaymentSummary"),
  customerName: document.querySelector("#customerName"),
  clearCart: document.querySelector("#clearCart"),
  holdBill: document.querySelector("#holdBill"),
  holdPaymentBill: document.querySelector("#holdPaymentBill"),
  openBillWaitlist: document.querySelector("#openBillWaitlist"),
  closeBillWaitlist: document.querySelector("#closeBillWaitlist"),
  billWaitlistCount: document.querySelector("#billWaitlistCount"),
  billWaitlistDialog: document.querySelector("#billWaitlistDialog"),
  billWaitlist: document.querySelector("#billWaitlist"),
  billDraftStatus: document.querySelector("#billDraftStatus"),
  billWaitlistStatus: document.querySelector("#billWaitlistStatus"),
  billPaymentHoldStatus: document.querySelector("#billPaymentHoldStatus"),
  checkoutButton: document.querySelector("#checkoutButton"),
  summary: document.querySelector("#summary"),
  stats: document.querySelector("#stats"),
  posPaymentBreakdown: document.querySelector("#posPaymentBreakdown"),
  recentOrdersDateFilter: document.querySelector("#recentOrdersDateFilter"),
  orderHistory: document.querySelector("#orderHistory"),
  receiptDialog: document.querySelector("#receiptDialog"),
  receiptContent: document.querySelector("#receiptContent"),
  printReceipt: document.querySelector("#printReceipt"),
  printToken: document.querySelector("#printToken"),
  closeReceipt: document.querySelector("#closeReceipt"),
  confirmationDialog: document.querySelector("#confirmationDialog"),
  confirmationContent: document.querySelector("#confirmationContent"),
  confirmationPrint: document.querySelector("#confirmationPrint"),
  confirmationPrintToken: document.querySelector("#confirmationPrintToken"),
  confirmationClose: document.querySelector("#confirmationClose"),
  addItemDialog: document.querySelector("#addItemDialog"),
  addItemForm: document.querySelector("#addItemForm"),
  cancelAddItem: document.querySelector("#cancelAddItem"),
  selectedProductText: document.querySelector("#selectedProductText"),
  dialogAmount: document.querySelector("#dialogAmount"),
  dialogQuantity: document.querySelector("#dialogQuantity"),
  calculatedQuantity: document.querySelector("#calculatedQuantity"),
  stockTransferDialog: document.querySelector("#stockTransferDialog"),
  stockTransferTitle: document.querySelector("#stockTransferTitle"),
  stockTransferForm: document.querySelector("#stockTransferForm"),
  cancelStockTransfer: document.querySelector("#cancelStockTransfer"),
  stockTransferItem: document.querySelector("#stockTransferItem"),
  stockTransferItemList: document.querySelector("#stockTransferItemList"),
  stockTransferType: document.querySelector("#stockTransferType"),
  stockTransferDestination: document.querySelector("#stockTransferDestination"),
  stockTransferQuantity: document.querySelector("#stockTransferQuantity"),
  stockTransferStatus: document.querySelector("#stockTransferStatus"),
  cancelStockTransferEdit: document.querySelector("#cancelStockTransferEdit"),
  sendStockTransfer: document.querySelector("#sendStockTransfer"),
  stockTransferDateFilter: document.querySelector("#stockTransferDateFilter"),
  stockTransferHistory: document.querySelector("#stockTransferHistory"),
  ownerEmployeeDialog: document.querySelector("#ownerEmployeeDialog"),
  ownerEmployeeDialogClose: document.querySelector("#ownerEmployeeDialogClose"),
  ownerTodayReportDialog: document.querySelector("#ownerTodayReportDialog"),
  ownerTodayReportForm: document.querySelector("#ownerTodayReportForm"),
  ownerTodayReportDate: document.querySelector("#ownerTodayReportDate"),
  ownerTodayReportToday: document.querySelector("#ownerTodayReportToday"),
  ownerTodayReportCancel: document.querySelector("#ownerTodayReportCancel"),
  ownerEditOrderDialog: document.querySelector("#ownerEditOrderDialog"),
  ownerEditOrderForm: document.querySelector("#ownerEditOrderForm"),
  ownerEditOrderCancel: document.querySelector("#ownerEditOrderCancel"),
  ownerEditOrderInvoiceId: document.querySelector("#ownerEditOrderInvoiceId"),
  ownerEditCustomerName: document.querySelector("#ownerEditCustomerName"),
  ownerEditPaymentMethod: document.querySelector("#ownerEditPaymentMethod"),
  ownerEditDiscount: document.querySelector("#ownerEditDiscount"),
  ownerEditTaxRate: document.querySelector("#ownerEditTaxRate"),
  ownerEditOrderSummary: document.querySelector("#ownerEditOrderSummary"),
  ownerDeleteBill: document.querySelector("#ownerDeleteBill"),
};

initialize();

async function initialize() {
  applyTheme();
  bindEvents();
  await hydrateState();
  startLiveSync();
  await fetchOwnerEmployees();
  await fetchServerInfo();
  render();
}

function bindEvents() {
  for (const layout of [elements.appLayout, elements.adminLayout, elements.ownerLayout]) {
    for (const button of layout.querySelectorAll("[data-compact-target]")) {
      button.addEventListener("click", () => showCompactPane(layout, button.dataset.compactTarget));
    }
  }
  elements.loginOwner.addEventListener("click", () => login("Owner", elements.ownerPassword.value));
  elements.loginAdmin.addEventListener("click", () => login("Admin", elements.adminPassword.value));
  elements.cashierLoginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    login("Cashier", elements.cashierPassword.value);
  });
  elements.warehouseLoginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    login("Warehouse", elements.warehousePassword.value);
  });
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.addEventListener("click", toggleTheme);
  });
  elements.logoutButton.addEventListener("click", logout);
  elements.posBackDashboard.addEventListener("click", returnToRoleDashboard);
  elements.adminLogoutButton.addEventListener("click", logout);
  elements.ownerLogoutButton.addEventListener("click", logout);
  elements.adminStockChecking.addEventListener("click", openStockCheckingPage);
  elements.adminLowStock.addEventListener("click", openLowStockPage);
  elements.adminStockTransfer.addEventListener("click", openStockTransferDialog);
  elements.adminLedger.addEventListener("click", openLedgerPage);
  elements.adminBackup.addEventListener("click", downloadDatabaseBackup);
  elements.adminRestore.addEventListener("click", () => elements.adminRestoreFile.click());
  elements.adminRestoreFile.addEventListener("change", restoreDatabaseBackup);
  elements.adminOutletSelect.addEventListener("change", (event) => switchOutlet(event.target.value));
  elements.adminAddOutlet.addEventListener("click", () => createOutletFromInput(elements.adminOutletName));
  elements.adminDateFilter.addEventListener("input", (event) => {
    state.adminDateFilter = event.target.value || getCurrentDateValue();
    renderAdmin();
  });
  elements.ownerViewPos.addEventListener("click", openPosFromOwner);
  elements.ownerManageItems.addEventListener("click", () => {
    if (state.role === "Owner") window.location.href = "admin-menu.html";
  });
  elements.ownerEmployeesButton.addEventListener("click", openOwnerEmployeeDialog);
  elements.ownerLowStock.addEventListener("click", openLowStockPage);
  elements.ownerStockTransfer.addEventListener("click", openStockTransferDialog);
  elements.ownerExpense.addEventListener("click", openExpensePage);
  elements.ownerStockHistory.addEventListener("click", openStockReceiveHistoryPage);
  elements.ownerReports.addEventListener("click", () => showOwnerSection("reports"));
  elements.ownerLedger.addEventListener("click", openLedgerPage);
  elements.ownerTodayGlance.addEventListener("click", openPosTodayGlancePage);
  elements.ownerDailyBills.addEventListener("click", () => showOwnerSection("dailyBills"));
  elements.ownerProfitLoss.addEventListener("click", () => {
    if (state.role === "Owner") window.location.href = "owner-profit-loss.html";
  });
  elements.ownerBillDate.addEventListener("change", () => {
    state.ownerBillDate = elements.ownerBillDate.value;
    renderOwnerBills();
  });
  elements.ownerBillsToday.addEventListener("click", () => {
    state.ownerBillDate = "";
    renderOwnerBills();
  });
  elements.ownerTodayReport.addEventListener("click", openTodayAllReportDialog);
  document.querySelectorAll("[data-owner-section-button]").forEach((button) => {
    button.addEventListener("click", () => showOwnerSection(button.dataset.ownerSectionButton));
  });
  elements.ownerBackup.addEventListener("click", downloadDatabaseBackup);
  elements.ownerRestore.addEventListener("click", () => elements.ownerRestoreFile.click());
  elements.ownerRestoreFile.addEventListener("change", restoreDatabaseBackup);
  elements.ownerOutletSelect.addEventListener("change", (event) => switchOutlet(event.target.value));
  elements.ownerAddOutlet.addEventListener("click", () => createOutletFromInput(elements.ownerOutletName));
  elements.ownerRenameOutlet.addEventListener("click", openOutletEditDialog);
  elements.ownerDeleteOutlet.addEventListener("click", deleteSelectedOutlet);
  elements.outletEditForm.addEventListener("submit", saveOutletName);
  elements.cancelOutletEdit.addEventListener("click", () => elements.outletEditDialog.close());
  elements.outletEditDialog.addEventListener("cancel", (event) => {
    if (state.outletUpdatePending) event.preventDefault();
  });
  elements.ownerEmployeeForm.addEventListener("submit", handleOwnerEmployeeSubmit);
  elements.ownerEmployeeAccess.addEventListener("change", () => syncOwnerEmployeeOutlet());
  elements.ownerEmployeeDialogClose.addEventListener("click", closeOwnerEmployeeDialog);
  elements.ownerEmployeeCancelEdit.addEventListener("click", resetOwnerEmployeeForm);
  elements.ownerTodayReportForm.addEventListener("submit", handleTodayAllReportSubmit);
  elements.ownerTodayReportToday.addEventListener("click", () => {
    elements.ownerTodayReportDate.value = getOwnerBillDate();
  });
  elements.ownerTodayReportCancel.addEventListener("click", () => elements.ownerTodayReportDialog.close());
  elements.ownerDateFilter.addEventListener("input", (event) => {
    state.ownerDateFilter = event.target.value || getCurrentDateValue();
    renderOwner();
  });
  elements.posNavRecentOrders.addEventListener("click", openPosRecentOrdersPage);
  elements.posLowStock.addEventListener("click", openLowStockPage);
  elements.posExpense.addEventListener("click", openExpensePage);
  elements.posStockTransfer.addEventListener("click", openStockTransferPage);
  elements.posStockReceiveHistory.addEventListener("click", openStockReceiveHistoryPage);
  elements.posSidebarToggle.addEventListener("click", togglePosSidebar);
  elements.categoryFilters.addEventListener("wheel", scrollCategoryFilters, { passive: false });
  elements.categoryFilters.addEventListener("click", selectCategoryFilter);
  elements.searchInput.addEventListener("input", (event) => {
    state.search = event.target.value.trim().toLowerCase();
    persistState(STORAGE_KEYS.search, state.search);
    elements.catalogScroll.scrollTop = 0;
    renderCatalog();
  });
  elements.discount.addEventListener("input", (event) => {
    state.discount = event.target.value || "0";
    persistCurrentBill();
    renderSummary();
  });
  elements.taxRate.addEventListener("input", (event) => {
    state.taxRate = event.target.value || "0";
    persistCurrentBill();
    renderSummary();
  });
  elements.paymentModes.addEventListener("change", renderPayment);
  elements.splitPaymentSection.addEventListener("input", renderPayment);
  elements.paymentForm.addEventListener("submit", completeSale);
  elements.cancelPayment.addEventListener("click", () => elements.paymentDialog.close());
  elements.paymentDialog.addEventListener("cancel", (event) => {
    if (state.salePending || state.billDraftBusy) event.preventDefault();
  });
  elements.customerName.addEventListener("input", (event) => {
    state.customerName = event.target.value;
    persistCurrentBill();
  });
  elements.recentOrdersDateFilter?.addEventListener("input", (event) => {
    state.recentOrdersDateFilter = event.target.value || getCurrentDateValue();
    renderOrders();
  });
  elements.clearCart.addEventListener("click", clearCart);
  elements.holdBill.addEventListener("click", holdCurrentBill);
  elements.holdPaymentBill.addEventListener("click", holdCurrentBill);
  elements.openBillWaitlist.addEventListener("click", () => {
    setWaitlistStatus("");
    renderBillWaitlist();
    elements.billWaitlistDialog.showModal();
  });
  elements.closeBillWaitlist.addEventListener("click", () => elements.billWaitlistDialog.close());
  elements.billWaitlistDialog.addEventListener("cancel", (event) => {
    if (state.billDraftBusy) event.preventDefault();
  });
  elements.billWaitlist.addEventListener("click", (event) => {
    const button = event.target.closest("[data-held-bill]");
    if (button?.dataset.action === "resume") resumeHeldBill(button.dataset.heldBill);
    else if (button?.dataset.action === "discard") discardHeldBill(button.dataset.heldBill);
  });
  elements.cancelOrderService.addEventListener("click", () => elements.orderServiceDialog.close());
  elements.selectTakeaway.addEventListener("click", () => setOrderService("Takeaway"));
  elements.selectDineIn.addEventListener("click", showDineInTagField);
  elements.dineInForm.addEventListener("submit", submitDineInTag);
  elements.dineInTag.addEventListener("input", () => elements.dineInTag.setCustomValidity(""));
  elements.dineInItems.addEventListener("change", syncDineInItemSelection);
  elements.selectAllDineInItems.addEventListener("change", () => {
    for (const input of getDineInItemInputs()) input.checked = elements.selectAllDineInItems.checked;
    syncDineInItemSelection();
  });
  elements.checkoutButton.addEventListener("click", openOrderServiceDialog);
  elements.printReceipt.addEventListener("click", () => printReceiptForMode("bill"));
  elements.printToken.addEventListener("click", () => printReceiptForMode("token"));
  elements.closeReceipt.addEventListener("click", () => elements.receiptDialog.close());
  elements.confirmationPrint.addEventListener("click", () => printReceiptForMode("bill"));
  elements.confirmationPrintToken.addEventListener("click", () => printReceiptForMode("token"));
  elements.confirmationClose.addEventListener("click", () => elements.confirmationDialog.close());
  [elements.receiptDialog, elements.confirmationDialog].forEach((dialog) => {
    dialog.addEventListener("cancel", (event) => {
      if (state.printBusy) event.preventDefault();
    });
  });
  elements.addItemForm.addEventListener("submit", handleAddItemSubmit);
  elements.cancelAddItem.addEventListener("click", closeAddItemDialog);
  elements.addItemDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeAddItemDialog();
  });
  elements.stockTransferForm.addEventListener("submit", handleStockTransferSubmit);
  elements.cancelStockTransfer.addEventListener("click", closeStockTransferDialog);
  elements.stockTransferType.addEventListener("change", () => resetStockTransferDestination());
  elements.stockTransferDestination.addEventListener("change", loadStockTransferCatalog);
  elements.stockTransferDialog.addEventListener("cancel", (event) => {
    if (state.stockTransferBusy) event.preventDefault();
  });
  elements.cancelStockTransferEdit.addEventListener("click", () => resetStockTransferForm());
  elements.stockTransferHistory.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-transfer-action]");
    if (state.role !== "Owner" || state.stockTransferBusy || !button) return;
    const entry = state.pendingTransfers.find(({ id }) => id === button.dataset.transferId);
    if (!entry) return;
    if (button.dataset.transferAction === "edit") {
      resetStockTransferForm(entry);
      elements.stockTransferType.focus();
    } else deletePendingStockTransfer(entry);
  });
  elements.stockTransferDateFilter.addEventListener("input", renderStockTransferHistory);
  elements.ownerEditOrderForm.addEventListener("submit", handleOwnerOrderEditSubmit);
  elements.ownerEditOrderCancel.addEventListener("click", closeOwnerEditOrderDialog);
  elements.ownerEditOrderDialog.addEventListener("cancel", (event) => {
    if (state.ownerBillBusy) event.preventDefault();
  });
  elements.ownerDeleteBill.addEventListener("click", deleteOwnerBill);
  [elements.ownerEditDiscount, elements.ownerEditTaxRate].forEach((input) => {
    input.addEventListener("input", renderOwnerEditOrderSummary);
  });
  elements.dialogAmount.addEventListener("input", () => syncDialogFields("amount"));
  elements.dialogQuantity.addEventListener("input", () => syncDialogFields("quantity"));
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  window.localStorage.setItem(STORAGE_KEYS.theme, state.theme);
  applyTheme();
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.textContent = state.theme === "dark" ? "Light Mode" : "Dark Mode";
  });
}

async function hydrateState() {
  const requestedOutletId = state.activeOutletId;
  await hydrateOutlets();
  if (requestedOutletId !== state.activeOutletId) return;
  if (!state.outlets.some((outlet) => outlet.id === requestedOutletId)) {
    state.activeOutletId = window.PosDb.setActiveOutletId("main");
  }
  const outletId = state.activeOutletId;
  const billKey = counterBillKey();
  const stored = await window.PosDb.loadMany({
    [STORAGE_KEYS.products]: seedProducts,
    [STORAGE_KEYS.orders]: [],
    [STORAGE_KEYS.expenses]: [],
    [STORAGE_KEYS.pendingTransfers]: [],
    [STORAGE_KEYS.transferHistory]: [],
    [STORAGE_KEYS.search]: "",
    [STORAGE_KEYS.activeCategory]: "All",
    [STORAGE_KEYS.session]: null,
    ...(billKey ? { [billKey]: null } : {}),
    [STORAGE_KEYS.posSidebarCollapsed]: false,
  }, outletId);
  if (outletId !== state.activeOutletId || billKey !== counterBillKey()) {
    return;
  }

  state.products = stored[STORAGE_KEYS.products].map((product) => ({
    ...product,
    minStock: Number(product.minStock ?? 5),
  }));
  state.orders = stored[STORAGE_KEYS.orders];
  state.expenses = stored[STORAGE_KEYS.expenses];
  state.pendingTransfers = stored[STORAGE_KEYS.pendingTransfers];
  state.transferHistory = stored[STORAGE_KEYS.transferHistory];
  const bills = billKey ? stored[billKey] : null;
  restoreCurrentBill(bills?.current);
  state.heldBills = bills?.held || [];
  setBillDraftStatus("");
  state.search = stored[STORAGE_KEYS.search];
  state.activeCategory = stored[STORAGE_KEYS.activeCategory];
  state.role = null;
  state.currentView = "login";
  state.posSidebarCollapsed = Boolean(stored[STORAGE_KEYS.posSidebarCollapsed]);
  return outletId;
}

async function hydrateOutlets() {
  try {
    state.outlets = await window.PosDb.getOutlets();
  } catch (error) {
    console.warn("Failed to load outlets", error);
    state.outlets = [{ id: "main", name: "Main Outlet" }];
  }
}

function startLiveSync() {
  window.PosDb.watch(
    [
      STORAGE_KEYS.products,
      STORAGE_KEYS.orders,
      STORAGE_KEYS.expenses,
      STORAGE_KEYS.pendingTransfers,
      STORAGE_KEYS.transferHistory,
    ],
    (values) => {
      state.products = (values[STORAGE_KEYS.products] || []).map((product) => ({
        ...product,
        minStock: Number(product.minStock ?? 5),
      }));
      state.orders = values[STORAGE_KEYS.orders] || [];
      state.expenses = values[STORAGE_KEYS.expenses] || [];
      state.pendingTransfers = values[STORAGE_KEYS.pendingTransfers] || [];
      state.transferHistory = values[STORAGE_KEYS.transferHistory] || [];
      render();
    },
    5000,
    () => state.activeOutletId
  );
}

async function fetchServerInfo() {
  if (!["Admin", "Owner"].includes(state.role)) {
    state.serverInfo = null;
    return;
  }

  try {
    const response = await window.PosDb.getServerInfo();
    state.serverInfo = response;
  } catch (error) {
    console.warn("Failed to fetch server info", error);
    state.serverInfo = null;
  }
}

async function fetchOwnerEmployees() {
  if (state.role !== "Owner") {
    state.ownerEmployees = [];
    return;
  }

  try {
    const response = await window.PosDb.getOwnerEmployees();
    state.ownerEmployees = response.employees || [];
    renderOwnerEmployees();
  } catch (error) {
    console.warn("Failed to fetch owner employees", error);
  }
}

function renderServerInfo() {
  if (!elements.serverInfo || !elements.ownerServerInfo) {
    return;
  }

  if (!state.serverInfo) {
    const unavailableMarkup = `
      <div class="summary-row">
        <span>Status</span>
        <strong>Server info unavailable</strong>
      </div>
    `;
    elements.serverInfo.innerHTML = unavailableMarkup;
    elements.ownerServerInfo.innerHTML = unavailableMarkup;
    return;
  }

  const networkText = (state.serverInfo.networkUrls || []).length
    ? state.serverInfo.networkUrls.map((url) => `<div>${escapeHtml(url)}</div>`).join("")
    : "<div>No LAN URL detected</div>";

  const serverMarkup = `
    <div class="summary-row">
      <span>Local URL</span>
      <strong>${escapeHtml(state.serverInfo.localUrl)}</strong>
    </div>
    <div class="summary-row server-info-block">
      <span>LAN URLs</span>
      <strong>${networkText}</strong>
    </div>
  `;
  elements.serverInfo.innerHTML = serverMarkup;
  elements.ownerServerInfo.innerHTML = serverMarkup;
}

async function downloadDatabaseBackup() {
  if (!requireAdmin()) {
    return;
  }

  try {
    const sql = await window.PosDb.downloadBackup();
    const blob = new Blob([sql], { type: "application/sql" });
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = downloadUrl;
    anchor.download = `sweet-shop-pos-backup-${new Date().toISOString().slice(0, 10)}.sql`;
    anchor.click();
    URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    window.alert("Backup failed.");
  }
}

async function restoreDatabaseBackup(event) {
  if (!requireAdmin()) {
    return;
  }

  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  const confirmed = window.confirm(
    "Restore will overwrite database objects from the selected SQL backup. Continue?"
  );
  if (!confirmed) {
    event.target.value = "";
    return;
  }

  try {
    const sql = await file.text();
    await window.PosDb.restoreBackup(sql);
    await hydrateState();
    await fetchServerInfo();
    render();
    window.alert("Database restored.");
  } catch (error) {
    window.alert("Restore failed.");
  } finally {
    event.target.value = "";
  }
}

function render() {
  syncFormFields();
  renderAuth();
  renderOutletControls();
  renderFilters();
  renderCatalog();
  renderCart();
  renderSummary();
  renderStats();
  renderPosPaymentBreakdown();
  renderOrders();
  renderAdmin();
  renderOwner();
  renderPendingTransfers();
  renderStockTransferHistory();
  renderServerInfo();
}

function renderOutletControls() {
  const outlets = state.outlets.length ? state.outlets : [{ id: "main", name: "Main Outlet" }];
  const activeOutlet = outlets.find((outlet) => outlet.id === state.activeOutletId) || outlets[0];
  const options = outlets
    .map((outlet) => `<option value="${escapeHtml(outlet.id)}">${escapeHtml(outlet.name)}</option>`)
    .join("");

  [elements.cashierOutletSelect, elements.adminOutletSelect, elements.ownerOutletSelect].forEach((select) => {
    if (!select) {
      return;
    }
    const selectedId = select === elements.cashierOutletSelect && !state.role &&
      outlets.some(({ id }) => id === select.value) ? select.value : activeOutlet.id;
    select.innerHTML = options;
    select.value = selectedId;
  });

  if (elements.posOutletName) {
    elements.posOutletName.textContent = activeOutlet ? `Outlet: ${activeOutlet.name}` : "";
    elements.compactPosOutlet.textContent = activeOutlet?.name || "";
  }
  elements.ownerRenameOutlet.disabled = state.role !== "Owner" || Boolean(state.outletUpdatePending);
  elements.ownerDeleteOutlet.disabled = elements.ownerRenameOutlet.disabled || activeOutlet.id === "main";
  elements.ownerDeleteOutlet.title = activeOutlet.id === "main" ? "The main outlet cannot be deleted" : "";
}

async function switchOutlet(outletId) {
  const previousRole = state.role;
  const previousView = state.currentView;
  const nextOutletId = window.PosDb.setActiveOutletId(outletId);
  state.activeOutletId = nextOutletId;
  const loadedOutletId = await hydrateState();
  if (!loadedOutletId || state.activeOutletId !== loadedOutletId) {
    return;
  }
  state.role = previousRole;
  state.currentView = previousView;
  render();
  if (state.role === "Cashier" || state.currentView === "POS") {
    refreshProductPhotoFallbacks();
  }
}

function openOutletEditDialog() {
  if (state.role !== "Owner" || state.outletUpdatePending) return;
  const outlet = state.outlets.find(({ id }) => id === state.activeOutletId);
  if (!outlet) return;
  elements.outletEditForm.dataset.outletId = outlet.id;
  elements.outletEditName.value = outlet.name;
  elements.outletEditDialog.showModal();
  elements.outletEditName.select();
}

async function saveOutletName(event) {
  event.preventDefault();
  if (state.role !== "Owner" || state.outletUpdatePending) return;
  const name = elements.outletEditName.value.trim();
  if (!name) {
    window.alert("Enter an outlet name.");
    return;
  }

  state.outletUpdatePending = true;
  elements.saveOutletEdit.disabled = true;
  elements.cancelOutletEdit.disabled = true;
  try {
    await window.PosDb.renameOutlet(elements.outletEditForm.dataset.outletId, name);
    await hydrateOutlets();
    elements.outletEditDialog.close();
  } catch (error) {
    window.alert(error.message || "Could not rename outlet.");
  } finally {
    state.outletUpdatePending = false;
    elements.saveOutletEdit.disabled = false;
    elements.cancelOutletEdit.disabled = false;
    renderOutletControls();
  }
}

async function deleteSelectedOutlet() {
  if (state.role !== "Owner" || state.outletUpdatePending) return;
  const outlet = state.outlets.find(({ id }) => id === state.activeOutletId);
  if (!outlet || outlet.id === "main") return;
  if (!window.confirm(`Remove "${outlet.name}" from the outlet list? Its bills and stock records will be kept.`)) return;

  state.outletUpdatePending = true;
  elements.ownerDeleteOutlet.disabled = true;
  try {
    await window.PosDb.deleteOutlet(outlet.id);
    if (state.activeOutletId === outlet.id) {
      await switchOutlet("main");
    } else {
      await hydrateOutlets();
    }
  } catch (error) {
    window.alert(error.message || "Could not delete outlet.");
  } finally {
    state.outletUpdatePending = false;
    renderOutletControls();
  }
}

async function createOutletFromInput(input) {
  const name = input.value.trim();
  if (!name) {
    window.alert("Enter outlet name.");
    return;
  }

  try {
    const outlet = await window.PosDb.createOutlet(name);
    input.value = "";
    await switchOutlet(outlet.id);
  } catch (error) {
    window.alert(error.message || "Could not create outlet.");
  }
}

async function login(role, password) {
  if (state.loginPending) return;
  state.loginPending = true;
  try {
    const username = { Cashier: elements.cashierLoginId.value, Admin: elements.adminLoginId.value,
      Warehouse: elements.warehouseLoginId.value }[role];
    const session = await window.PosDb.login(role, password, {
      username, outletId: role === "Cashier" ? elements.cashierOutletSelect.value : undefined,
    });
    if (session.user?.outletId) {
      state.activeOutletId = window.PosDb.setActiveOutletId(session.user.outletId);
    }
    const nextRole = session.user?.role || null;
    if (nextRole === "Warehouse") {
      window.location.assign("warehouse.html");
      return;
    }
    state.role = nextRole;
    state.operatorId = session.user?.username || null;
    state.currentView = nextRole;
    persistState(STORAGE_KEYS.session, nextRole);
    await hydrateState();
    state.role = nextRole;
    state.currentView = nextRole || "login";
    showCompactPane(elements.appLayout, "catalog");
    showCompactPane(elements.ownerLayout, "overview");
    showCompactPane(elements.adminLayout, "overview");
    clearLoginInputs();
    showLoginMessage("");
    await fetchOwnerEmployees();
    await fetchServerInfo();
    render();
    if (state.role === "Cashier") {
      refreshProductPhotoFallbacks();
    }
  } catch (error) {
    showLoginMessage(error.message || "Could not log in.");
  } finally {
    state.loginPending = false;
  }
}

async function logout() {
  try {
    await window.PosDb.logout();
  } catch (error) {
    console.warn("Logout failed", error);
  }
  state.role = null;
  state.operatorId = null;
  state.heldBills = [];
  restoreCurrentBill();
  state.currentView = "login";
  state.serverInfo = null;
  persistState(STORAGE_KEYS.session, null);
  renderAuth();
}

function renderAuth() {
  const loggedIn = Boolean(state.role);
  const viewingPos = loggedIn && (state.role === "Cashier" || state.currentView === "POS");
  const viewingAdmin = loggedIn && state.role === "Admin" && state.currentView !== "POS";
  const viewingOwner = loggedIn && state.role === "Owner" && state.currentView !== "POS";
  elements.loginScreen.hidden = loggedIn;
  elements.appLayout.hidden = !viewingPos;
  elements.adminLayout.hidden = !viewingAdmin;
  elements.ownerLayout.hidden = !viewingOwner;
  elements.loginScreen.style.display = loggedIn ? "none" : "grid";
  elements.appLayout.style.display = viewingPos ? "grid" : "none";
  elements.adminLayout.style.display = viewingAdmin ? "grid" : "none";
  elements.ownerLayout.style.display = viewingOwner ? "grid" : "none";
  elements.userRole.textContent = loggedIn ? `${state.role} Login` : "";
  elements.posBackDashboard.hidden = !loggedIn || !["Admin", "Owner"].includes(state.role) || state.currentView !== "POS";
  elements.appLayout.classList.toggle("sidebar-collapsed", state.posSidebarCollapsed);
  renderPosSidebarToggle();
}

function showCompactPane(layout, pane) {
  layout.dataset.compactView = pane;
  for (const button of layout.querySelectorAll("[data-compact-target]")) {
    button.setAttribute("aria-pressed", String(button.dataset.compactTarget === pane));
  }
}

function renderPosSidebarToggle() {
  if (!elements.posSidebarToggle) {
    return;
  }

  elements.posSidebarToggle.querySelector("use").setAttribute(
    "href", `ledger-icons.svg#panel-left-${state.posSidebarCollapsed ? "open" : "close"}`
  );
  elements.posSidebarToggle.setAttribute(
    "aria-label",
    state.posSidebarCollapsed ? "Open quick actions" : "Hide quick actions"
  );
}

function openPosFromAdmin() {
  if (!["Admin", "Owner"].includes(state.role)) {
    return;
  }
  state.currentView = "POS";
  showCompactPane(elements.appLayout, "catalog");
  elements.userRole.textContent = `${state.role} Session`;
  renderAuth();
  refreshProductPhotoFallbacks();
}

function openPosFromOwner() {
  openPosFromAdmin();
}

function returnToRoleDashboard() {
  if (!["Admin", "Owner"].includes(state.role)) {
    return;
  }

  state.currentView = state.role;
  renderAuth();
}

function togglePosSidebar() {
  state.posSidebarCollapsed = !state.posSidebarCollapsed;
  persistState(STORAGE_KEYS.posSidebarCollapsed, state.posSidebarCollapsed);
  renderAuth();
}

function showLoginMessage(message) {
  elements.loginMessage.hidden = !message;
  elements.loginMessage.textContent = message;
}

function clearLoginInputs() {
  elements.ownerPassword.value = "";
  elements.adminPassword.value = "";
  elements.cashierPassword.value = "";
  elements.warehousePassword.value = "";
}

function requireAdmin() {
  if (!["Admin", "Owner"].includes(state.role)) {
    window.alert("Admin or Owner access required.");
    return false;
  }
  return true;
}

function clearAllOrders() {
  if (!requireAdmin()) {
    return;
  }
  state.orders = [];
  persistState(STORAGE_KEYS.orders, state.orders);
  renderOrders();
}

function renderFilters() {
  const categories = ["All", ...new Set(state.products.map((product) => product.category))];
  const strip = elements.categoryFilters;
  const buttons = Array.from(strip.children);
  if (buttons.length === categories.length &&
      buttons.every((button, index) => button.dataset.category === categories[index])) {
    updateCategorySelection();
    return;
  }

  strip.innerHTML = categories
    .map(
      (category) => `
        <button
          type="button"
          class="filter-button"
          data-category="${escapeHtml(category)}"
        >
          ${escapeHtml(category)}
        </button>
      `
    )
    .join("");

  updateCategorySelection();
}

function updateCategorySelection() {
  for (const button of elements.categoryFilters.children) {
    const active = button.dataset.category === state.activeCategory;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function selectCategoryFilter(event) {
  const button = event.target.closest("button[data-category]");
  if (!button || button.dataset.category === state.activeCategory) {
    return;
  }
  state.activeCategory = button.dataset.category;
  persistState(STORAGE_KEYS.activeCategory, state.activeCategory);
  updateCategorySelection();
  elements.catalogScroll.scrollTop = 0;
  renderCatalog();
}

function scrollCategoryFilters(event) {
  if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) {
    return;
  }
  const strip = event.currentTarget;
  const maxScroll = strip.scrollWidth - strip.clientWidth;
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
  const next = Math.max(0, Math.min(maxScroll, strip.scrollLeft + event.deltaY * scale));
  if (next !== strip.scrollLeft) {
    event.preventDefault();
    strip.scrollLeft = next;
  }
}

async function refreshProductPhotoFallbacks() {
  const outletId = state.activeOutletId;
  try {
    const photos = await window.PosDb.getProductPhotos(outletId);
    if (state.role && state.activeOutletId === outletId) {
      state.productPhotoFallbacks = { outletId, photos };
      renderCatalog();
    }
  } catch (error) {
    console.warn("Could not load matching item photos", error);
  }
}

function getPosProductPhoto(product) {
  if (product.photo != null) {
    return getProductPhoto(product.photo);
  }
  const fallback = state.productPhotoFallbacks;
  return fallback?.outletId === state.activeOutletId ? getProductPhoto(fallback.photos[product.id]) : "";
}

function renderCatalog() {
  const products = state.products.filter((product) => {
    const matchesSearch =
      product.name.toLowerCase().includes(state.search) ||
      product.category.toLowerCase().includes(state.search);
    const matchesCategory =
      state.activeCategory === "All" || product.category === state.activeCategory;
    return matchesSearch && matchesCategory;
  });

  if (!products.length) {
    elements.catalog.innerHTML = `<div class="empty-state">No matching products found.</div>`;
    return;
  }

  elements.catalog.innerHTML = products
    .map((product) => {
      const photo = renderProductPhoto({ photo: getPosProductPhoto(product) }, { eager: true });
      return `
        <article class="product-card">
          <span class="product-tag">${escapeHtml(product.category)}</span>
          ${photo ? `<div class="product-photo-frame">${photo}</div>` : ""}
          <div>
            <h3>${escapeHtml(product.name)}</h3>
            <div class="product-meta">
              <span>${formatCurrency(product.price)} / ${escapeHtml(product.unit)}</span>
              <span class="${product.stock > 0 ? "text-success" : "text-danger"}">
                Stock: ${formatNumber(product.stock)} ${escapeHtml(product.unit)}
              </span>
            </div>
          </div>
          <div class="product-actions">
            <button type="button" class="button" data-add="${product.id}">Add</button>
          </div>
        </article>
      `;
    })
    .join("");

  elements.catalog.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => openAddItemDialog(button.dataset.add));
  });
}

function openAddItemDialog(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) {
    return;
  }

  state.pendingProductId = productId;
  elements.selectedProductText.textContent = `${product.name} - Default rate ${formatCurrency(product.price)} per ${product.unit}`;
  elements.dialogAmount.value = "";
  elements.dialogQuantity.value = "";
  renderCalculatedQuantity();
  elements.addItemDialog.showModal();
}

function openOrderServiceDialog() {
  if (!state.cart.length) {
    window.alert("Cart is empty.");
    return;
  }
  elements.dineInTag.value = state.orderService?.tagNumber || "";
  elements.dineInTag.setCustomValidity("");
  const taggedIds = new Set(state.orderService?.taggedProductIds || []);
  elements.dineInItems.innerHTML = state.cart.map((item) => `
    <label class="dine-in-product-option">
      <input type="checkbox" name="taggedProduct" value="${escapeHtml(item.id)}"${taggedIds.has(String(item.id)) ? " checked" : ""} />
      <span>${escapeHtml(item.name)} (${formatNumber(item.quantity)} ${escapeHtml(item.unit)})</span>
    </label>
  `).join("");
  syncDineInItemSelection();
  const wasDineIn = state.orderService?.orderType === "Dine In";
  elements.dineInForm.hidden = !wasDineIn;
  elements.selectDineIn.setAttribute("aria-expanded", String(wasDineIn));
  elements.orderServiceDialog.showModal();
}

function getDineInItemInputs() {
  return [...elements.dineInItems.querySelectorAll('input[name="taggedProduct"]')];
}

function syncDineInItemSelection() {
  const inputs = getDineInItemInputs();
  const count = inputs.filter((input) => input.checked).length;
  elements.selectAllDineInItems.checked = count > 0 && count === inputs.length;
  elements.selectAllDineInItems.indeterminate = count > 0 && count < inputs.length;
  elements.dineInItemsError.hidden = true;
}

function showDineInTagField() {
  elements.dineInForm.hidden = false;
  elements.selectDineIn.setAttribute("aria-expanded", "true");
  elements.dineInTag.focus();
}

function submitDineInTag(event) {
  event.preventDefault();
  const tagNumber = elements.dineInTag.value.trim();
  if (!tagNumber) {
    elements.dineInTag.setCustomValidity("Enter the tag number.");
    elements.dineInTag.reportValidity();
    return;
  }
  const inputs = getDineInItemInputs();
  const taggedProductIds = inputs.filter((input) => input.checked).map((input) => input.value);
  if (!taggedProductIds.length) {
    elements.dineInItemsError.hidden = false;
    inputs[0]?.focus();
    return;
  }
  setOrderService("Dine In", tagNumber, taggedProductIds);
}

function setOrderService(orderType, tagNumber = "", taggedProductIds = []) {
  state.orderService = { orderType, tagNumber, taggedProductIds };
  persistCurrentBill();
  elements.orderServiceDialog.close();
  openPaymentDialog();
}

function openStockTransferDialog() {
  if (!requireAdmin()) {
    return;
  }

  elements.stockTransferDateFilter.value = "";
  resetStockTransferForm();
  renderStockTransferHistory();
  elements.stockTransferDialog.showModal();
}

function closeStockTransferDialog() {
  state.stockTransferCatalog = null;
  elements.stockTransferDialog.close();
}

async function resetStockTransferForm(entry = null) {
  state.editingStockTransfer = entry;
  elements.stockTransferTitle.textContent = entry ? "Edit Transfer Request" : "Stock Transfer";
  elements.sendStockTransfer.textContent = entry ? "Save Changes" : "Send Request";
  elements.cancelStockTransferEdit.hidden = !entry;
  elements.stockTransferType.value = entry?.transferType || "in";
  elements.stockTransferItem.value = "";
  elements.stockTransferQuantity.value = entry?.quantity ?? "";
  setStockTransferStatus("");
  const preferred = entry ? entry.destinationOutletId ?? (entry.transferType === "out" ? "__other__" : state.activeOutletId) : undefined;
  const loading = resetStockTransferDestination(preferred);
  const catalog = state.stockTransferCatalog;
  await loading;
  if (entry && state.editingStockTransfer === entry && state.stockTransferCatalog === catalog && catalog.products) {
    const item = catalog.products.find(({ id }) => id === entry.productId);
    elements.stockTransferItem.value = item?.name || entry.productName;
  }
}

function resetStockTransferDestination(preferred) {
  const isItemOut = elements.stockTransferType.value === "out";
  const outlets = state.outlets.filter((outlet) => !isItemOut || outlet.id !== state.activeOutletId);
  const options = outlets.map((outlet) =>
    `<option value="${escapeHtml(outlet.id)}">${escapeHtml(outlet.name)}</option>`
  ).join("");
  elements.stockTransferDestination.innerHTML =
    '<option value="" disabled>Select a shop</option>' + options +
    (isItemOut ? '<option value="__other__">Other destination</option>' : "");
  elements.stockTransferDestination.value = preferred ?? (isItemOut ? "" : state.activeOutletId);
  return loadStockTransferCatalog();
}

async function loadStockTransferCatalog() {
  const destinationId = elements.stockTransferDestination.value;
  const outletId = elements.stockTransferType.value === "out" ? state.activeOutletId : destinationId;
  const catalog = { outletId, products: null };
  const previous = state.stockTransferCatalog;
  state.stockTransferCatalog = catalog;
  const item = elements.stockTransferItem;
  if (previous?.outletId !== outletId) item.value = "";
  item.disabled = true;
  elements.stockTransferItemList.innerHTML = "";
  if (!destinationId) return;
  item.placeholder = "Loading items...";
  let products;
  try {
    products = outletId === state.activeOutletId ? state.products : (await window.PosDb.loadMany({
      [STORAGE_KEYS.products]: [],
    }, outletId))[STORAGE_KEYS.products];
  } catch (error) {
    if (state.stockTransferCatalog === catalog) item.placeholder = "Could not load items";
    console.warn("Could not load transfer catalog", error);
    return;
  }
  if (state.stockTransferCatalog !== catalog) return;
  catalog.products = products;
  item.disabled = false;
  item.placeholder = "Type item name";
  elements.stockTransferItemList.innerHTML = products.map((product) =>
    `<option value="${escapeHtml(product.name)}" label="${escapeHtml(`${product.name} (${formatNumber(product.stock)} ${product.unit})`)}"></option>`
  ).join("");
}

function scrollToSection(element) {
  if (!element) {
    return;
  }
  element.scrollIntoView({ behavior: "smooth", block: "start" });
}

function openStockTransferPage() {
  window.location.href = "stock-transfer.html";
}

function openStockReceiveHistoryPage() {
  window.location.href = "stock-receive-history.html";
}

function openExpensePage() {
  window.location.href = "expense.html";
}

function openPosTodayGlancePage() {
  window.location.href = "pos-today.html";
}

function openPosRecentOrdersPage() {
  window.location.href = "pos-recent-orders.html";
}

function openLedgerPage() {
  window.location.href = "ledger.html";
}

function openTodayAllReportDialog() {
  elements.ownerTodayReportDate.max = elements.ownerTodayReportDate.value = getOwnerBillDate();
  elements.ownerTodayReportDialog.showModal();
}

function handleTodayAllReportSubmit(event) {
  event.preventDefault();
  const reportDate = elements.ownerTodayReportDate.value || getOwnerBillDate();
  elements.ownerTodayReportDialog.close();
  window.location.href = `today-report.html?date=${encodeURIComponent(reportDate)}&pdf=1`;
}

function openLowStockPage() {
  window.location.href = "low-stock.html";
}

function openStockCheckingPage() {
  window.location.href = "stock-checking.html";
}

async function handleStockTransferSubmit(event) {
  event.preventDefault();

  if (state.stockTransferBusy || !requireAdmin()) {
    return;
  }

  const itemQuery = elements.stockTransferItem.value.trim();
  const transferType = elements.stockTransferType.value;
  const destination = elements.stockTransferDestination;
  const outletId = transferType === "in" ? destination.value : state.activeOutletId;
  const catalog = state.stockTransferCatalog;
  if (!destination.value || catalog?.outletId !== outletId || !catalog.products) return;
  const quantityToAdd = Number(elements.stockTransferQuantity.value);
  const product = resolveStockTransferProduct(itemQuery, catalog.products);

  if (!product || quantityToAdd <= 0) {
    if (!product) {
      window.alert("Choose a valid item from the stock list.");
    }
    return;
  }

  if (transferType === "out" && quantityToAdd > product.stock) {
    window.alert(`Only ${formatNumber(product.stock)} ${product.unit} available in stock.`);
    return;
  }

  const editing = state.editingStockTransfer;
  if (editing && state.role !== "Owner") return;
  const confirmed = window.confirm(
    `${editing ? "Update request to" : "Send"} ${formatNumber(quantityToAdd)} ${product.unit} of ${product.name} to ${destination.selectedOptions[0].textContent}?`
  );
  if (!confirmed) {
    return;
  }

  const payload = { productId: product.id, quantity: quantityToAdd, transferType,
    destinationOutletId: destination.value === "__other__" ? null : destination.value };
  const requestOutlet = state.activeOutletId;
  const destinationName = destination.selectedOptions[0].textContent;
  setStockTransferBusy(true);
  try {
    if (editing) {
      const result = await window.PosDb.updateStockTransfer(editing.id, requestOutlet, editing.revision ?? 0, payload);
      applyStockTransferLists(result, requestOutlet);
      await resetStockTransferForm();
      setStockTransferStatus(result.outletId === requestOutlet ? "Request updated." : `Request updated and moved to ${destinationName}.`);
    } else {
      const result = await window.PosDb.sendStockTransfer({ id: crypto.randomUUID(), ...payload }, outletId);
      closeStockTransferDialog();
      applyStockTransferLists(result, outletId);
    }
  } catch (error) {
    setStockTransferStatus(error.message || "Could not save the transfer request.", true);
  } finally {
    setStockTransferBusy(false);
  }
}

function setStockTransferStatus(message, error = false) {
  elements.stockTransferStatus.hidden = !message;
  elements.stockTransferStatus.textContent = message;
  elements.stockTransferStatus.classList.toggle("text-danger", error);
}

function setStockTransferBusy(busy) {
  state.stockTransferBusy = busy;
  elements.stockTransferForm.inert = busy;
}

function applyStockTransferLists(result, outletId) {
  if (state.activeOutletId !== outletId) return;
  state.pendingTransfers = result.pendingTransfers;
  state.transferHistory = result.transferHistory;
  render();
}

async function deletePendingStockTransfer(entry) {
  if (!window.confirm(`Delete this pending transfer for ${entry.productName}? Stock will not change.`)) return;
  const outletId = state.activeOutletId;
  setStockTransferBusy(true);
  try {
    const result = await window.PosDb.deleteStockTransfer(entry.id, outletId, entry.revision ?? 0);
    applyStockTransferLists(result, outletId);
    if (state.editingStockTransfer?.id === entry.id) await resetStockTransferForm();
    setStockTransferStatus("Pending request deleted.");
  } catch (error) {
    setStockTransferStatus(error.message || "Could not delete the transfer request.", true);
  } finally {
    setStockTransferBusy(false);
  }
}

function resolveStockTransferProduct(query, products) {
  if (!query) {
    return null;
  }

  const normalizedQuery = query.toLowerCase();
  const exactMatch = products.find((item) => item.name.trim().toLowerCase() === normalizedQuery);
  if (exactMatch) {
    return exactMatch;
  }

  const partialMatches = products.filter((item) => item.name.toLowerCase().includes(normalizedQuery));
  if (partialMatches.length === 1) {
    return partialMatches[0];
  }

  return null;
}

function renderPendingTransfers() {
  const pendingCount = state.pendingTransfers.length;
  elements.posStockTransferCount.hidden = pendingCount === 0;
  elements.posStockTransferCount.textContent = String(pendingCount);
}

function renderStockTransferHistory() {
  if (!elements.stockTransferHistory) {
    return;
  }

  const selectedDate = elements.stockTransferDateFilter.value;
  const filteredEntries = selectedDate
    ? state.transferHistory.filter((entry) => getOwnerBillDate(entry.createdAt) === selectedDate)
    : state.transferHistory;

  if (!filteredEntries.length) {
    elements.stockTransferHistory.innerHTML = `<div class="empty-state">No stock transfer entries for the selected date.</div>`;
    return;
  }

  const pendingIds = new Set(state.pendingTransfers.map(({ id }) => id));
  const visibleEntries = state.role === "Owner"
    ? [...filteredEntries.filter(({ id }) => pendingIds.has(id)), ...filteredEntries.filter(({ id }) => !pendingIds.has(id)).slice(0, 30)]
    : filteredEntries.slice(0, 30);
  elements.stockTransferHistory.innerHTML = visibleEntries
    .map(
      (entry) => `
        <article class="order-card transfer-card">
          <div class="order-row">
            <strong>${escapeHtml(entry.productName)}</strong>
            <strong>${formatNumber(entry.quantity)} ${escapeHtml(entry.unit)}</strong>
          </div>
          <div class="order-row muted">
            <span>${entry.transferType === "out" ? "Item Out" : "Item In"}${entry.destinationOutletName ? ` | To: ${escapeHtml(entry.destinationOutletName)}` : ""}</span>
            <span>${new Date(entry.createdAt).toLocaleString("en-IN")}</span>
          </div>
          <div class="order-row muted">
            <span>Requested by ${escapeHtml(entry.requestedBy || "Admin")}</span>
            <span>${escapeHtml(entry.status || "Pending")}</span>
          </div>
          <div class="order-row muted">
            <span>Amount: ${formatCurrency(entry.amount ?? ((entry.rate || 0) * (entry.quantity || 0)))}</span>
          </div>
          ${state.role === "Owner" && pendingIds.has(entry.id) ? `
          <div class="receipt-actions">
            <button class="ghost-button" type="button" data-transfer-action="edit" data-transfer-id="${escapeHtml(entry.id)}">Edit</button>
            <button class="ghost-button danger-button" type="button" data-transfer-action="delete" data-transfer-id="${escapeHtml(entry.id)}">Delete</button>
          </div>` : ""}
        </article>
      `
    )
    .join("");
}

function closeAddItemDialog() {
  state.pendingProductId = null;
  elements.addItemDialog.close();
}

function syncDialogFields(source) {
  const product = state.products.find((item) => item.id === state.pendingProductId);
  if (!product || product.price <= 0) {
    renderCalculatedQuantity();
    return;
  }

  if (source === "amount") {
    const amount = Number(elements.dialogAmount.value) || 0;
    const quantity = amount / product.price;
    elements.dialogQuantity.value = quantity > 0 ? quantity.toFixed(4) : "";
  }

  if (source === "quantity") {
    const quantity = Number(elements.dialogQuantity.value) || 0;
    const amount = quantity * product.price;
    elements.dialogAmount.value = quantity > 0 ? amount.toFixed(2) : "";
  }

  renderCalculatedQuantity();
}

function renderCalculatedQuantity() {
  const quantity = Number(elements.dialogQuantity.value) || 0;
  const product = state.products.find((item) => item.id === state.pendingProductId);
  elements.calculatedQuantity.textContent = product ? `${formatNumber(quantity)} ${product.unit}` : formatNumber(quantity);
}

function handleAddItemSubmit(event) {
  event.preventDefault();

  if (!state.pendingProductId) {
    return;
  }

  const amount = Number(elements.dialogAmount.value);
  const quantity = Number(elements.dialogQuantity.value);
  const product = state.products.find((item) => item.id === state.pendingProductId);
  const price = product?.price || 0;

  addToCart(state.pendingProductId, quantity, price);
}

function addToCart(productId, quantity, price) {
  const product = state.products.find((item) => item.id === productId);
  if (!product || quantity <= 0 || price <= 0) {
    return;
  }

  const existing = state.cart.find((item) => item.id === productId);
  const requested = (existing?.quantity || 0) + quantity;
  if (requested > product.stock) {
    window.alert(`Only ${formatNumber(product.stock)} ${product.unit} in stock.`);
    return;
  }

  if (existing) {
    existing.quantity = requested;
    existing.amount = Number((existing.amount + quantity * price).toFixed(2));
    existing.price = requested > 0 ? Number((existing.amount / existing.quantity).toFixed(2)) : price;
    existing.hindiName = product.hindiName || existing.hindiName || getDefaultHindiName(product.name);
    existing.category = product.category || existing.category || "";
    existing.tokenDepartment = product.tokenDepartment || existing.tokenDepartment || product.category || "Counter";
  } else {
    state.cart.push({
      id: product.id,
      name: product.name,
      hindiName: product.hindiName || getDefaultHindiName(product.name),
      category: product.category,
      tokenDepartment: product.tokenDepartment || product.category || "Counter",
      unit: product.unit,
      price,
      amount: Number((quantity * price).toFixed(2)),
      quantity,
    });
  }

  closeAddItemDialog();
  persistCurrentBill();
  renderCart();
  renderSummary();
}

function renderCart() {
  elements.holdBill.disabled = !state.cart.length || state.billDraftBusy || state.salePending;
  elements.billWaitlistCount.textContent = `(${state.heldBills.length})`;
  elements.compactBillCount.textContent = `(${state.cart.length})`;

  if (!state.cart.length) {
    elements.cartItems.className = "cart-items empty-state";
    elements.cartItems.textContent = "Add products to start billing.";
    return;
  }

  elements.cartItems.className = "cart-items";
  elements.cartItems.innerHTML = state.cart
    .map((item) => {
      const lineTotal = item.amount ?? item.price * item.quantity;
      return `
        <article class="cart-item">
          <div class="cart-row">
            <strong>${escapeHtml(item.name)}</strong>
            <strong>${formatCurrency(lineTotal)}</strong>
          </div>
          <div class="cart-row muted">
            <span>${formatCurrency(item.price)} / ${escapeHtml(item.unit)}</span>
            <span>${formatNumber(item.quantity)} ${escapeHtml(item.unit)}</span>
          </div>
          <div class="cart-controls">
            <button type="button" class="mini-button" data-change="${item.id}" data-delta="-0.25">-</button>
            <button type="button" class="mini-button" data-change="${item.id}" data-delta="0.25">+</button>
            <button type="button" class="ghost-button" data-remove="${item.id}">Remove</button>
          </div>
        </article>
      `;
    })
    .join("");

  elements.cartItems.querySelectorAll("[data-change]").forEach((button) => {
    button.addEventListener("click", () => updateCartQuantity(button.dataset.change, Number(button.dataset.delta)));
  });

  elements.cartItems.querySelectorAll("[data-remove]").forEach((button) => {
    button.addEventListener("click", () => removeFromCart(button.dataset.remove));
  });
}

function updateCartQuantity(productId, delta) {
  const cartItem = state.cart.find((item) => item.id === productId);
  const product = state.products.find((item) => item.id === productId);
  if (!cartItem || !product) {
    return;
  }

  const nextQty = Number((cartItem.quantity + delta).toFixed(2));
  if (nextQty <= 0) {
    removeFromCart(productId);
    return;
  }

  if (nextQty > product.stock) {
    window.alert(`Only ${formatNumber(product.stock)} ${product.unit} in stock.`);
    return;
  }

  const unitPrice = cartItem.price;
  cartItem.quantity = nextQty;
  cartItem.amount = Number((unitPrice * nextQty).toFixed(2));
  persistCurrentBill();
  renderCart();
  renderSummary();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter((item) => item.id !== productId);
  if (!state.cart.length) state.orderService = null;
  persistCurrentBill();
  renderCart();
  renderSummary();
}

function clearCart() {
  restoreCurrentBill();
  persistCurrentBill();
  syncFormFields();
  renderCart();
  renderSummary();
}

function counterBillKey() {
  return state.operatorId && `sweet-shop-pos:counter-bills:${JSON.stringify([state.operatorId, state.activeOutletId])}`;
}

function currentBill() {
  return structuredClone({
    items: state.cart, customerName: state.customerName, discount: state.discount,
    taxRate: state.taxRate, orderService: state.orderService,
  });
}

function restoreCurrentBill(bill) {
  state.cart = bill?.items || [];
  state.customerName = bill?.customerName || "";
  state.discount = bill?.discount ?? "0";
  state.taxRate = bill?.taxRate ?? "0";
  state.orderService = bill?.orderService || null;
}

function persistCurrentBill() {
  const key = counterBillKey();
  if (!key) return;
  window.PosDb.save(key, { current: currentBill(), held: state.heldBills }).catch(() => {
    setBillDraftStatus("Could not keep this bill draft on this device.", true);
  });
}

function setBillDraftStatus(message, error = false) {
  elements.billDraftStatus.textContent = message;
  elements.billDraftStatus.classList.toggle("text-danger", error);
}

function setWaitlistStatus(message, error = false) {
  elements.billWaitlistStatus.textContent = message;
  elements.billWaitlistStatus.classList.toggle("text-danger", error);
}

function makeHeldBill(bill) {
  return { ...bill, id: crypto.randomUUID(), heldAt: new Date().toISOString() };
}

function heldBillLabel(bill) {
  return bill.customerName.trim() || `Walk-in #${bill.id.slice(0, 5).toUpperCase()}`;
}

function renderBillWaitlist() {
  if (!state.heldBills.length) {
    elements.billWaitlist.innerHTML = '<div class="empty-state">No bills on hold.</div>';
    return;
  }
  elements.billWaitlist.innerHTML = state.heldBills.map((bill) => `
    <article class="order-card">
      <div class="order-row">
        <strong>${escapeHtml(heldBillLabel(bill))}</strong>
        <strong>${formatCurrency(Math.max(sumBillItems(bill.items) - Number(bill.discount || 0), 0))}</strong>
      </div>
      <div class="order-row muted">
        <span>${new Date(bill.heldAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
        ${bill.orderService?.tagNumber ? `<span>Tag ${escapeHtml(bill.orderService.tagNumber)}</span>` : ""}
      </div>
      <div class="order-row muted">${escapeHtml(bill.items.map((item) =>
        `${item.name} (${formatNumber(item.quantity)} ${item.unit})`).join(", "))}</div>
      <div class="receipt-actions">
        <button class="ghost-button danger-button" type="button" data-action="discard" data-held-bill="${bill.id}">Remove</button>
        <button class="button accent" type="button" data-action="resume" data-held-bill="${bill.id}">
          ${state.cart.length ? "Hold &amp; Resume" : "Resume"}
        </button>
      </div>
    </article>
  `).join("");
}

async function updateCounterBills(current, held) {
  const key = counterBillKey();
  if (!key || state.billDraftBusy || state.salePending) return false;
  state.billDraftBusy = true;
  elements.appLayout.inert = elements.billWaitlist.inert = elements.paymentForm.inert = true;
  elements.closeBillWaitlist.disabled = true;
  try {
    // Commit the active bill and waitlist together so a hold or swap cannot leave two copies.
    await window.PosDb.save(key, { current, held });
    restoreCurrentBill(current);
    state.heldBills = held;
    syncFormFields();
    renderSummary();
    return true;
  } catch {
    const message = "Could not update the waitlist. Your bill was not changed.";
    if (elements.billWaitlistDialog.open) setWaitlistStatus(message, true);
    else if (elements.paymentDialog.open) elements.billPaymentHoldStatus.textContent = message;
    else setBillDraftStatus(message, true);
    return false;
  } finally {
    state.billDraftBusy = false;
    elements.appLayout.inert = elements.billWaitlist.inert = elements.paymentForm.inert = false;
    elements.closeBillWaitlist.disabled = false;
    renderCart();
    if (elements.billWaitlistDialog.open) renderBillWaitlist();
  }
}

async function holdCurrentBill() {
  if (!state.cart.length || state.billDraftBusy || state.salePending) return;
  const bill = makeHeldBill(currentBill());
  if (!await updateCounterBills(null, [bill, ...state.heldBills])) return;
  if (elements.paymentDialog.open) elements.paymentDialog.close();
  setBillDraftStatus(`${heldBillLabel(bill)} is on hold.`);
  elements.openBillWaitlist.focus();
}

async function resumeHeldBill(id) {
  const bill = state.heldBills.find((entry) => entry.id === id);
  if (!bill) return;
  const previous = state.cart.length ? makeHeldBill(currentBill()) : null;
  const held = state.heldBills.filter((entry) => entry.id !== id);
  if (previous) held.unshift(previous);
  if (!await updateCounterBills(bill, held)) return;
  elements.billWaitlistDialog.close();
  setBillDraftStatus(previous ? `${heldBillLabel(previous)} held. ${heldBillLabel(bill)} resumed.` : `${heldBillLabel(bill)} resumed.`);
  elements.checkoutButton.focus();
}

async function discardHeldBill(id) {
  const bill = state.heldBills.find((entry) => entry.id === id);
  if (!bill || state.billDraftBusy || !window.confirm(`Remove the held bill for ${heldBillLabel(bill)}?`)) return;
  if (!await updateCounterBills(currentBill(), state.heldBills.filter((entry) => entry.id !== id))) return;
  setWaitlistStatus("Held bill removed.");
  elements.closeBillWaitlist.focus();
}

function sumBillItems(items) {
  return items.reduce((sum, item) => sum + (item.amount ?? item.price * item.quantity), 0);
}

function getSaleTotals() {
  const subtotal = sumBillItems(state.cart);
  const discount = Number(elements.discount.value) || 0;
  const total = Math.max(subtotal - discount, 0);
  const gst = getIncludedGstBreakdown(total);
  return { subtotal, discount, total, gst };
}

function getSelectedPaymentMethod() {
  return elements.paymentModes.querySelector("input:checked")?.value || "";
}

function renderPayment() {
  const method = getSelectedPaymentMethod();
  const isSplitBill = method === "Split Bill";
  const { total } = getSaleTotals();
  elements.paymentTotal.textContent = formatCurrency(total);
  elements.confirmPayment.disabled = !method || state.salePending;
  elements.splitPaymentSection.hidden = !isSplitBill;
  elements.splitPaymentSection.querySelectorAll("input").forEach((input) => {
    input.disabled = !isSplitBill;
  });
  if (!isSplitBill) return;

  const splitTotal = Object.values(getSplitPayments()).reduce((sum, amount) => sum + amount, 0);
  const splitRemaining = Number((total - splitTotal).toFixed(2));
  elements.splitPaymentSummary.innerHTML = `
    <div class="summary-row">
      <span>Paid So Far</span>
      <strong>${formatCurrency(splitTotal)}</strong>
    </div>
    <div class="summary-row ${splitRemaining === 0 ? "text-success" : "text-danger"}">
      <span>Remaining</span>
      <strong>${formatCurrency(splitRemaining)}</strong>
    </div>
  `;
}

function renderSummary() {
  const { subtotal, discount, total, gst } = getSaleTotals();
  elements.summary.innerHTML = `
    <div class="summary-row">
      <span>Subtotal</span>
      <strong>${formatCurrency(subtotal)}</strong>
    </div>
    <div class="summary-row">
      <span>Discount</span>
      <strong>${formatCurrency(discount)}</strong>
    </div>
    <div class="summary-row">
      <span>CGST (${GST_HALF_RATE}%)</span>
      <strong>${formatCurrency(gst.cgst)}</strong>
    </div>
    <div class="summary-row">
      <span>SGST (${GST_HALF_RATE}%)</span>
      <strong>${formatCurrency(gst.sgst)}</strong>
    </div>
    <div class="summary-row summary-total">
      <span>Total</span>
      <strong>${formatCurrency(total)}</strong>
    </div>
  `;
}

function renderStats() {
  if (!elements.stats) {
    return;
  }

  const todaysOrders = state.orders.filter((order) => isToday(order.createdAt));
  const todaysRevenue = todaysOrders.reduce((sum, order) => sum + order.total, 0);
  const todaysDiscount = todaysOrders.reduce((sum, order) => sum + Number(order.discount || 0), 0);
  const todaysExpenses = state.expenses
    .filter((expense) => isToday(expense.createdAt))
    .reduce((sum, expense) => sum + expense.amount, 0);

  elements.stats.innerHTML = `
    <article class="stat-card">
      <span>Today's Sales</span>
      <strong>${formatCurrency(todaysRevenue)}</strong>
    </article>
    <article class="stat-card">
      <span>Orders Today</span>
      <strong>${todaysOrders.length}</strong>
    </article>
    <article class="stat-card">
      <span>Today's Expenses</span>
      <strong>${formatCurrency(todaysExpenses)}</strong>
    </article>
    <article class="stat-card">
      <span>Today's Discount</span>
      <strong>${formatCurrency(todaysDiscount)}</strong>
    </article>
    <article class="stat-card">
      <span>Total Orders</span>
      <strong>${state.orders.length}</strong>
    </article>
  `;
}

function renderPosPaymentBreakdown() {
  if (!elements.posPaymentBreakdown) {
    return;
  }

  const todaysOrders = state.orders.filter((order) => isToday(order.createdAt));
  const paymentTotals = todaysOrders.reduce((acc, order) => {
    if (order.paymentMethod === "Split Bill" && order.paymentBreakdown) {
      Object.entries(order.paymentBreakdown).forEach(([method, amount]) => {
        acc[method] = (acc[method] || 0) + Number(amount || 0);
      });
      acc["Split Bill"] = (acc["Split Bill"] || 0) + Number(order.total || 0);
      return acc;
    }

    acc[order.paymentMethod] = (acc[order.paymentMethod] || 0) + Number(order.total || 0);
    return acc;
  }, {});

  elements.posPaymentBreakdown.innerHTML = ["Cash", "Card", "UPI", "Credit", "Split Bill"]
    .map(
      (method) => `
        <article class="stat-card">
          <span>${escapeHtml(method)}</span>
          <strong>${formatCurrency(paymentTotals[method] || 0)}</strong>
        </article>
      `
    )
    .join("");
}

function renderOwner() {
  if (!elements.ownerStats) {
    return;
  }

  const filteredOrders = getOwnerFilteredOrders();
  const filteredExpenses = getOwnerFilteredExpenses();
  const filteredTransfers = getOwnerFilteredTransferEntries();
  const totalSale = state.orders.reduce((sum, order) => sum + order.total, 0);
  const filteredSale = filteredOrders.reduce((sum, order) => sum + order.total, 0);
  const filteredDiscount = filteredOrders.reduce((sum, order) => sum + Number(order.discount || 0), 0);
  const expenseTotal = filteredExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const itemIn = filteredTransfers
    .filter((entry) => entry.transferType === "in" && entry.status === "Accepted")
    .reduce((sum, entry) => sum + entry.quantity, 0);
  const itemOut = filteredTransfers
    .filter((entry) => entry.transferType === "out" && entry.status === "Accepted")
    .reduce((sum, entry) => sum + entry.quantity, 0);
  const pendingTransfers = filteredTransfers.filter((entry) => entry.status === "Pending").length;
  const paymentTotals = filteredOrders.reduce((acc, order) => {
    if (order.paymentMethod === "Split Bill" && order.paymentBreakdown) {
      Object.entries(order.paymentBreakdown).forEach(([method, amount]) => {
        acc[method] = (acc[method] || 0) + amount;
      });
      acc["Split Bill"] = (acc["Split Bill"] || 0) + order.total;
      return acc;
    }

    acc[order.paymentMethod] = (acc[order.paymentMethod] || 0) + order.total;
    return acc;
  }, {});
  const paymentCards = ["Cash", "Card", "UPI", "Credit", "Split Bill"]
    .map(
      (method) => `
        <article class="stat-card">
          <span>${escapeHtml(method)}</span>
          <strong>${formatCurrency(paymentTotals[method] || 0)}</strong>
        </article>
      `
    )
    .join("");

  elements.ownerStats.innerHTML = `
    <article class="stat-card">
      <span>Total Sale</span>
      <strong>${formatCurrency(totalSale)}</strong>
    </article>
    <article class="stat-card">
      <span>${state.ownerDateFilter ? "Filtered Sale" : "Today Sale"}</span>
      <strong>${formatCurrency(filteredSale)}</strong>
    </article>
    <article class="stat-card">
      <span>Expenses</span>
      <strong>${formatCurrency(expenseTotal)}</strong>
    </article>
    <article class="stat-card">
      <span>Today Bills</span>
      <strong>${filteredOrders.length}</strong>
    </article>
    <article class="stat-card">
      <span>Discount</span>
      <strong>${formatCurrency(filteredDiscount)}</strong>
    </article>
    <article class="stat-card">
      <span>Item In</span>
      <strong>${formatNumber(itemIn)}</strong>
    </article>
    ${paymentCards}
  `;

  elements.ownerPayments.innerHTML = paymentCards;

  elements.ownerTransfers.innerHTML = `
    <article class="stat-card">
      <span>Accepted Item In</span>
      <strong>${formatNumber(itemIn)}</strong>
    </article>
    <article class="stat-card">
      <span>Accepted Item Out</span>
      <strong>${formatNumber(itemOut)}</strong>
    </article>
    <article class="stat-card">
      <span>Pending Requests</span>
      <strong>${pendingTransfers}</strong>
    </article>
    <article class="stat-card">
      <span>Total Entries</span>
      <strong>${filteredTransfers.length}</strong>
    </article>
  `;

  renderOwnerEmployees();
  renderOwnerReports(filteredOrders);

  if (state.ownerActiveSection === "dailyBills") renderOwnerBills();
  applyOwnerSectionVisibility();
}

function renderOwnerBills() {
  if (state.role !== "Owner") return;

  const date = state.ownerBillDate || getOwnerBillDate();
  const orders = state.orders
    .filter((order) => order.createdAt && getOwnerBillDate(order.createdAt) === date)
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  elements.ownerBillDate.value = date;
  elements.ownerBillCount.textContent = `${orders.length} ${orders.length === 1 ? "bill" : "bills"}`;

  if (!orders.length) {
    elements.ownerOrders.innerHTML = '<div class="empty-state">No bills for the selected date.</div>';
    return;
  }

  elements.ownerOrders.innerHTML = orders
    .map(
      (order) => `
        <article class="order-card">
          <div class="order-row">
            <strong>${escapeHtml(order.invoiceId)}</strong>
            <strong>${formatCurrency(order.total)}</strong>
          </div>
          <div class="order-row muted">
            <span>${escapeHtml(order.customerName || "Walk-in customer")}</span>
            <span>${escapeHtml(order.paymentMethod)}</span>
          </div>
          <div class="order-row muted">
            <span>${new Date(order.createdAt).toLocaleString("en-IN", { timeZone: OWNER_BILL_TIME_ZONE })}</span>
            <span>${order.items.length} items</span>
          </div>
          <div class="order-row muted">Billed by ${escapeHtml(order.createdBy || "Not recorded")}</div>
          <div class="order-row">
            <button type="button" class="ghost-button" data-owner-edit-order="${escapeHtml(order.invoiceId)}">Edit Bill</button>
            <button type="button" class="ghost-button" data-view-order="${escapeHtml(order.invoiceId)}">View Bill</button>
          </div>
        </article>
      `
    )
    .join("");

  elements.ownerOrders.querySelectorAll("[data-owner-edit-order]").forEach((button) => {
    button.addEventListener("click", () => openOwnerEditOrderDialog(button.dataset.ownerEditOrder));
  });
  elements.ownerOrders.querySelectorAll("[data-view-order]").forEach((button) => {
    button.addEventListener("click", () => viewOrderBill(button.dataset.viewOrder));
  });
}

function showOwnerSection(sectionName) {
  state.ownerActiveSection = sectionName || "snapshot";
  const fromCompactMenu = elements.ownerLayout.dataset.compactView === "menu" &&
    elements.ownerLayout.querySelector("[data-compact-target=menu]").offsetWidth > 0;
  showCompactPane(elements.ownerLayout, "overview");
  if (fromCompactMenu) elements.ownerLayout.querySelector("[data-compact-target=overview]").focus();
  if (state.ownerActiveSection === "dailyBills") renderOwnerBills();
  applyOwnerSectionVisibility();
}

function applyOwnerSectionVisibility() {
  document.querySelectorAll("[data-owner-section]").forEach((section) => {
    section.hidden = section.dataset.ownerSection !== state.ownerActiveSection;
  });
  document.querySelectorAll("[data-owner-section-button]").forEach((button) => {
    button.classList.toggle("active", button.dataset.ownerSectionButton === state.ownerActiveSection);
  });
}

function renderAdmin() {
  if (!elements.adminOrders) {
    return;
  }

  const transferEntries = state.transferHistory.filter((entry) =>
    matchesDate(entry.acceptedAt || entry.createdAt, state.adminDateFilter || getCurrentDateValue())
  );

  if (!transferEntries.length) {
    elements.adminOrders.innerHTML = `<div class="empty-state">No stock transfer entries found for the selected date.</div>`;
    return;
  }

  elements.adminOrders.innerHTML = transferEntries
    .sort((left, right) => new Date(right.acceptedAt || right.createdAt) - new Date(left.acceptedAt || left.createdAt))
    .slice(0, 12)
    .map(
      (entry) => `
        <article class="order-card">
          <div class="order-row">
            <strong>${escapeHtml(entry.productName)}</strong>
            <strong>${formatNumber(entry.quantity)} ${escapeHtml(entry.unit)}</strong>
          </div>
          <div class="order-row muted">
            <span>${entry.transferType === "out" ? "Item Out" : "Item In"}</span>
            <span>${escapeHtml(entry.status || "Pending")}</span>
          </div>
          <div class="order-row muted">
            <span>${new Date(entry.acceptedAt || entry.createdAt).toLocaleString("en-IN")}</span>
            <span>${escapeHtml(entry.requestedBy || "Admin")}</span>
          </div>
          <div class="order-row muted">
            <span>${entry.acceptedBy ? `Accepted by ${escapeHtml(entry.acceptedBy)}` : "Not accepted yet"}</span>
            <span>${escapeHtml(entry.id || "")}</span>
          </div>
        </article>
      `
    )
    .join("");
}

function renderOwnerEmployees() {
  if (!elements.ownerEmployees) {
    return;
  }

  if (!state.ownerEmployees.length) {
    elements.ownerEmployees.innerHTML = `<div class="empty-state">No employees added yet.</div>`;
    return;
  }

  elements.ownerEmployees.innerHTML = state.ownerEmployees
    .map(
      (employee) => `
        <article class="order-card">
          <div class="order-row">
            <strong>${escapeHtml(employee.display_name || employee.username)}</strong>
            <strong>${escapeHtml(employee.access_scope || employee.role)}</strong>
          </div>
          <div class="order-row muted">
            <span>Login Name</span>
            <span>${escapeHtml(employee.display_name || employee.username)}</span>
          </div>
          ${["Cashier", "Both"].includes(employee.access_scope) ? `<div class="order-row muted">
            <span>POS Outlet</span>
            <span>${escapeHtml(state.outlets.find(({ id }) => id === employee.outlet_id)?.name || "Not assigned")}</span>
          </div>` : ""}
          <div class="order-row muted">
            <span>Updated</span>
            <span>${new Date(employee.updated_at).toLocaleString("en-IN")}</span>
          </div>
          <div class="receipt-actions">
            <button type="button" class="ghost-button" data-owner-edit-employee="${escapeHtml(employee.username)}">Edit</button>
            <button type="button" class="ghost-button" data-owner-delete-employee="${escapeHtml(employee.username)}">Delete</button>
          </div>
        </article>
      `
    )
    .join("");

  elements.ownerEmployees.querySelectorAll("[data-owner-edit-employee]").forEach((button) => {
    button.addEventListener("click", () => openOwnerEmployeeEdit(button.dataset.ownerEditEmployee));
  });
  elements.ownerEmployees.querySelectorAll("[data-owner-delete-employee]").forEach((button) => {
    button.addEventListener("click", () => deleteOwnerEmployee(button.dataset.ownerDeleteEmployee));
  });
}

function openOwnerEmployeeDialog() {
  if (!state.editingEmployeeUsername) {
    resetOwnerEmployeeForm();
  }
  if (elements.ownerEmployeeDialog?.showModal) {
    elements.ownerEmployeeDialog.showModal();
  }
}

function closeOwnerEmployeeDialog() {
  elements.ownerEmployeeDialog?.close();
  resetOwnerEmployeeForm();
}

function resetOwnerEmployeeForm() {
  state.editingEmployeeUsername = null;
  elements.ownerEmployeeForm.reset();
  elements.ownerEmployeeUsername.value = "";
  elements.ownerEmployeeSubmit.textContent = "Add Employee";
  elements.ownerEmployeeCancelEdit.hidden = true;
  elements.ownerEmployeePassword.required = true;
  syncOwnerEmployeeOutlet("");
}

function syncOwnerEmployeeOutlet(outletId = elements.ownerEmployeeOutlet.value) {
  const visible = ["Cashier", "Both"].includes(elements.ownerEmployeeAccess.value);
  const select = elements.ownerEmployeeOutlet;
  elements.ownerEmployeeOutletField.hidden = !visible;
  select.disabled = !visible;
  select.required = visible;
  select.replaceChildren(new Option("Select outlet", ""), ...state.outlets.map(({ id, name }) => new Option(name, id)));
  select.value = state.outlets.some(({ id }) => id === outletId) ? outletId : "";
}

function openOwnerEmployeeEdit(username) {
  const employee = state.ownerEmployees.find((entry) => entry.username === username);
  if (!employee) {
    return;
  }

  state.editingEmployeeUsername = employee.username;
  elements.ownerEmployeeUsername.value = employee.username;
  elements.ownerEmployeeName.value = employee.display_name || "";
  elements.ownerEmployeeAccess.value = employee.access_scope || "Cashier";
  syncOwnerEmployeeOutlet(employee.outlet_id || "");
  elements.ownerEmployeePassword.value = "";
  elements.ownerEmployeePassword.required = false;
  elements.ownerEmployeeSubmit.textContent = "Save Changes";
  elements.ownerEmployeeCancelEdit.hidden = false;
  openOwnerEmployeeDialog();
}

async function deleteOwnerEmployee(username) {
  if (state.role !== "Owner") {
    window.alert("Owner access required.");
    return;
  }

  const employee = state.ownerEmployees.find((entry) => entry.username === username);
  if (!employee) {
    return;
  }

  if (!window.confirm(`Delete employee ${employee.display_name || employee.username}?`)) {
    return;
  }

  try {
    await window.PosDb.deleteOwnerEmployee(username);
    if (state.editingEmployeeUsername === username) {
      resetOwnerEmployeeForm();
    }
    await fetchOwnerEmployees();
  } catch (error) {
    window.alert("Failed to delete employee.");
  }
}

async function handleOwnerEmployeeSubmit(event) {
  event.preventDefault();

  if (state.role !== "Owner") {
    window.alert("Owner access required.");
    return;
  }

  const name = elements.ownerEmployeeName.value.trim();
  const access = elements.ownerEmployeeAccess.value;
  const outletId = elements.ownerEmployeeOutlet.disabled ? null : elements.ownerEmployeeOutlet.value;
  const password = elements.ownerEmployeePassword.value;
  if (!name || (!state.editingEmployeeUsername && !password)) {
    return;
  }

  try {
    if (state.editingEmployeeUsername) {
      await window.PosDb.updateOwnerEmployee(state.editingEmployeeUsername, { name, access, password, outletId });
    } else {
      await window.PosDb.createOwnerEmployee({ name, access, password, outletId });
    }
    resetOwnerEmployeeForm();
    await fetchOwnerEmployees();
  } catch (error) {
    window.alert(error.message || "Failed to save employee.");
  }
}

function renderOwnerReports(filteredOrders) {
  const itemStats = getItemSalesStats(filteredOrders);
  const totalQuantitySold = itemStats.reduce((sum, item) => sum + item.quantitySold, 0);
  const averageOrderValue = filteredOrders.length
    ? filteredOrders.reduce((sum, order) => sum + order.total, 0) / filteredOrders.length
    : 0;
  const uniqueItemsSold = itemStats.length;
  const topItem = itemStats[0] || null;

  elements.ownerReportSummary.innerHTML = `
    <article class="stat-card">
      <span>Quantity Sold</span>
      <strong>${formatNumber(totalQuantitySold)}</strong>
    </article>
    <article class="stat-card">
      <span>Unique Items Sold</span>
      <strong>${uniqueItemsSold}</strong>
    </article>
    <article class="stat-card">
      <span>Average Bill Value</span>
      <strong>${formatCurrency(averageOrderValue)}</strong>
    </article>
    <article class="stat-card">
      <span>Most Selling Item</span>
      <strong>${escapeHtml(topItem ? topItem.name : "No sales")}</strong>
    </article>
  `;

  if (!itemStats.length) {
    elements.ownerTopItems.innerHTML = `<div class="empty-state">No item sales for the selected date.</div>`;
    elements.ownerItemReport.innerHTML = `<div class="empty-state">No item sales report for the selected date.</div>`;
    return;
  }

  elements.ownerTopItems.innerHTML = itemStats
    .slice(0, 5)
    .map(
      (item, index) => `
        <article class="order-card">
          <div class="order-row">
            <strong>#${index + 1} ${escapeHtml(item.name)}</strong>
            <strong>${formatNumber(item.quantitySold)} ${escapeHtml(item.unit)}</strong>
          </div>
          <div class="order-row muted">
            <span>Sales Amount</span>
            <span>${formatCurrency(item.salesAmount)}</span>
          </div>
          <div class="order-row muted">
            <span>Daily Requirement</span>
            <span>${formatNumber(item.dailyRequirement)} ${escapeHtml(item.unit)}</span>
          </div>
        </article>
      `
    )
    .join("");

  elements.ownerItemReport.innerHTML = `
    <table class="report-table">
      <thead>
        <tr>
          <th>Item</th>
          <th>Sold Qty</th>
          <th>Sales Amount</th>
          <th>Daily Requirement</th>
          <th>Current Stock</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${itemStats
          .map(
            (item) => `
              <tr>
                <td>${escapeHtml(item.name)}</td>
                <td>${formatNumber(item.quantitySold)} ${escapeHtml(item.unit)}</td>
                <td>${formatCurrency(item.salesAmount)}</td>
                <td>${formatNumber(item.dailyRequirement)} ${escapeHtml(item.unit)}</td>
                <td>${formatNumber(item.currentStock)} ${escapeHtml(item.unit)}</td>
                <td>${escapeHtml(item.currentStock <= item.dailyRequirement ? "Restock Soon" : "Healthy")}</td>
              </tr>
            `
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function getItemSalesStats(filteredOrders) {
  const salesByItem = new Map();

  filteredOrders.forEach((order) => {
    order.items.forEach((item) => {
      const existing = salesByItem.get(item.id) || {
        id: item.id,
        name: item.name,
        unit: item.unit,
        quantitySold: 0,
        salesAmount: 0,
      };

      existing.quantitySold += Number(item.quantity || 0);
      existing.salesAmount += Number(item.amount ?? (item.price * item.quantity) ?? 0);
      salesByItem.set(item.id, existing);
    });
  });

  return [...salesByItem.values()]
    .map((item) => {
      const product = state.products.find((productItem) => productItem.id === item.id);
      return {
        ...item,
        currentStock: Number(product?.stock ?? 0),
        dailyRequirement: getDailyRequirement(item.id),
      };
    })
    .sort((left, right) => right.quantitySold - left.quantitySold);
}

function getDailyRequirement(productId) {
  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - index);
    return date.toISOString().slice(0, 10);
  });

  const totalQuantity = state.orders.reduce((sum, order) => {
    if (!lastSevenDays.includes(new Date(order.createdAt).toISOString().slice(0, 10))) {
      return sum;
    }

    const soldItem = order.items.find((item) => item.id === productId);
    return sum + Number(soldItem?.quantity || 0);
  }, 0);

  return Number((totalQuantity / 7).toFixed(2));
}

function getOwnerFilteredOrders() {
  return state.orders.filter((order) =>
    matchesDate(order.createdAt, state.ownerDateFilter || getCurrentDateValue())
  );
}

function getAdminFilteredOrders() {
  return state.orders.filter((order) =>
    matchesDate(order.createdAt, state.adminDateFilter || getCurrentDateValue())
  );
}

function getOwnerFilteredExpenses() {
  return state.expenses.filter((expense) =>
    matchesDate(expense.createdAt, state.ownerDateFilter || getCurrentDateValue())
  );
}

function getOwnerFilteredTransferEntries() {
  return state.transferHistory.filter((entry) =>
    matchesDate(entry.acceptedAt || entry.createdAt, state.ownerDateFilter || getCurrentDateValue())
  );
}

function getLowStockProducts() {
  return state.products
    .filter((product) => product.stock <= Number(product.minStock ?? 5))
    .sort((left, right) => left.stock - right.stock);
}

function renderOrders() {
  if (!elements.orderHistory) {
    return;
  }

  const filteredOrders = state.orders.filter((order) =>
    matchesDate(order.createdAt, state.recentOrdersDateFilter || getCurrentDateValue())
  );

  if (!filteredOrders.length) {
    elements.orderHistory.innerHTML = `<div class="empty-state">No orders found for the selected date.</div>`;
    return;
  }

  elements.orderHistory.innerHTML = filteredOrders
    .slice(0, 8)
    .map(
      (order) => `
        <article class="order-card">
          <div class="order-row">
            <strong>${escapeHtml(order.invoiceId)}</strong>
            <strong>${formatCurrency(order.total)}</strong>
          </div>
          <div class="order-row muted">
            <span>${escapeHtml(order.customerName || "Walk-in customer")}</span>
            <span>${escapeHtml(order.paymentMethod)}</span>
          </div>
          <div class="order-row muted">
            <span>${new Date(order.createdAt).toLocaleString("en-IN")}</span>
            <span>${order.items.length} items</span>
          </div>
          <div class="order-row">
            <span>Billed by ${escapeHtml(order.createdBy || "Not recorded")}</span>
            <button type="button" class="ghost-button" data-view-order="${escapeHtml(order.invoiceId)}">View Bill</button>
          </div>
        </article>
      `
    )
    .join("");

  elements.orderHistory.querySelectorAll("[data-view-order]").forEach((button) => {
    button.addEventListener("click", () => viewOrderBill(button.dataset.viewOrder));
  });
}

function openPaymentDialog() {
  const { orderType, tagNumber, taggedProductIds } = state.orderService;
  elements.paymentOrderService.textContent = orderType === "Dine In"
    ? `Dine In | Tag No. ${tagNumber} (${taggedProductIds.length} selected)`
    : "Takeaway";
  elements.paymentForm.reset();
  elements.billPaymentHoldStatus.textContent = "";
  renderPayment();
  elements.paymentDialog.showModal();
}

async function completeSale(event) {
  event.preventDefault();
  if (state.salePending || state.billDraftBusy || !state.cart.length || !state.orderService) return;
  const { subtotal, discount, total, gst } = getSaleTotals();
  const paymentMethod = getSelectedPaymentMethod();
  if (!paymentMethod) return;
  const splitPayments = getSplitPayments();
  const splitTotal = Object.values(splitPayments).reduce((sum, amount) => sum + amount, 0);

  if (paymentMethod === "Split Bill") {
    if (Math.round(splitTotal * 100) !== Math.round(total * 100)) {
      window.alert("Split payment total must match the full bill amount.");
      return;
    }
  }

  const { orderType, tagNumber, taggedProductIds } = state.orderService;
  const taggedIds = new Set(taggedProductIds);
  const order = {
    customerName: elements.customerName.value.trim(),
    orderType,
    tagNumber,
    paymentMethod,
    paymentBreakdown: paymentMethod === "Split Bill" ? splitPayments : null,
    items: state.cart.map((item) => ({
      ...enrichOrderItemForToken(item),
      tagNumber: taggedIds.has(String(item.id)) ? tagNumber : "",
    })),
    subtotal,
    discount,
    taxRate: GST_RATE,
    tax: gst.total,
    cgst: gst.cgst,
    sgst: gst.sgst,
    gstIncluded: true,
    total,
  };

  state.salePending = true;
  elements.confirmPayment.disabled = true;
  elements.cancelPayment.disabled = true;
  elements.holdPaymentBill.disabled = true;
  elements.paymentModes.disabled = true;
  elements.splitPaymentSection.inert = true;
  try {
    const response = await window.PosDb.completeOrder(order, state.activeOutletId);
    const completedOrder = response.order;
    state.products = (response.products || []).map((product) => ({
      ...product,
      minStock: Number(product.minStock ?? 5),
    }));
    state.orders = response.orders || [];

    elements.paymentDialog.close();
    showConfirmation(completedOrder);
    restoreCurrentBill({ taxRate: String(GST_RATE) });
    setBillDraftStatus("");
    persistCurrentBill();
    render();
  } catch (error) {
    window.alert(error.message || "Sale failed.");
  } finally {
    state.salePending = false;
    elements.confirmPayment.disabled = false;
    elements.cancelPayment.disabled = false;
    elements.holdPaymentBill.disabled = false;
    elements.paymentModes.disabled = false;
    elements.splitPaymentSection.inert = false;
  }
}

function enrichOrderItemForToken(item) {
  const product = state.products.find((productItem) => productItem.id === item.id);
  return {
    ...item,
    hindiName: item.hindiName || product?.hindiName || getDefaultHindiName(item.name),
    category: item.category || product?.category || "",
    tokenDepartment: item.tokenDepartment || product?.tokenDepartment || product?.category || "Counter",
  };
}

function getIncludedGstBreakdown(total) {
  const taxableValue = Number(total || 0) / (1 + GST_RATE / 100);
  const cgst = Number((taxableValue * (GST_HALF_RATE / 100)).toFixed(2));
  const sgst = Number((taxableValue * (GST_HALF_RATE / 100)).toFixed(2));
  return {
    cgst,
    sgst,
    total: Number((cgst + sgst).toFixed(2)),
  };
}

function getOrderGstBreakdown(order) {
  if (Number.isFinite(Number(order.cgst)) && Number.isFinite(Number(order.sgst))) {
    return {
      cgst: Number(order.cgst || 0),
      sgst: Number(order.sgst || 0),
      total: Number(order.tax || 0),
    };
  }
  return getIncludedGstBreakdown(order.total);
}

function showReceipt(order, mode = "bill", options = {}) {
  state.activeReceiptOrder = order;
  state.allowTokenPrint = options.allowTokenPrint ?? state.allowTokenPrint ?? true;
  updatePrintButtons();
  elements.receiptContent.classList.toggle("token-print", mode === "token");
  elements.receiptContent.innerHTML =
    mode === "token" ? renderTokenMarkup(order, options.tokenDepartmentGroups) : renderBillMarkup(order);
  if (!elements.receiptDialog.open) {
    elements.receiptDialog.showModal();
  }
}

function renderBillMarkup(order) {
  const paymentDetails = getPaymentBreakdownText(order);
  const gst = getOrderGstBreakdown(order);
  const billRows = order.items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td>${formatNumber(item.quantity)} ${escapeHtml(item.unit)}</td>
          <td>${formatCurrency(item.amount ?? item.price * item.quantity)}</td>
        </tr>
      `
    )
    .join("");

  return `
    <section class="receipt-copy">
      <div class="receipt-brand">
        <p class="receipt-kicker">Customer Bill</p>
        <h3>Ramesh sweets</h3>
        <p class="receipt-muted">Thank you for shopping with us</p>
      </div>
      <div class="receipt-meta">
        <div class="receipt-meta-row">
          <span>Invoice</span>
          <strong>${escapeHtml(order.invoiceId)}</strong>
        </div>
        <div class="receipt-meta-row">
          <span>Date</span>
          <strong>${new Date(order.createdAt).toLocaleString("en-IN")}</strong>
        </div>
        <div class="receipt-meta-row">
          <span>Customer</span>
          <strong>${escapeHtml(order.customerName || "Walk-in customer")}</strong>
        </div>
        <div class="receipt-meta-row receipt-operator">
          <span>Billed by</span>
          <strong>${escapeHtml(order.createdBy || "Not recorded")}</strong>
        </div>
        ${renderOrderServiceRows(order, "receipt-meta-row")}
        <div class="receipt-meta-row">
          <span>Payment</span>
          <strong>${escapeHtml(order.paymentMethod)}</strong>
        </div>
        ${
          paymentDetails
            ? `<p class="receipt-muted receipt-payment-note">${escapeHtml(
                paymentDetails.replace(/^\s*-\s*/, "")
              )}</p>`
            : ""
        }
      </div>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>${billRows}</tbody>
      </table>
      <div class="summary-row"><span>Subtotal</span><strong>${formatCurrency(order.subtotal)}</strong></div>
      <div class="summary-row"><span>Discount</span><strong>${formatCurrency(order.discount)}</strong></div>
      <div class="summary-row"><span>CGST (${GST_HALF_RATE}%)</span><strong>${formatCurrency(gst.cgst)}</strong></div>
      <div class="summary-row"><span>SGST (${GST_HALF_RATE}%)</span><strong>${formatCurrency(gst.sgst)}</strong></div>
      <div class="summary-row summary-total"><span>Total</span><strong>${formatCurrency(order.total)}</strong></div>
      <p class="receipt-footer">Items: ${order.items.length} | Please keep this receipt for exchange and records.</p>
    </section>
  `;
}

function renderOrderServiceRows(order, rowClass) {
  if (!order.orderType) return "";
  return `
    <div class="${rowClass}"><span>Order Type</span><strong>${escapeHtml(order.orderType)}</strong></div>
    ${order.orderType === "Dine In" && order.tagNumber
      ? `<div class="${rowClass}"><span>Tag No.</span><strong>${escapeHtml(order.tagNumber)}</strong></div>`
      : ""}
  `;
}

function renderTokenMarkup(order, tokenDepartmentGroups = null) {
  const departmentGroups = tokenDepartmentGroups || getTokenDepartmentGroups(order);
  const takeawayLabel = order.orderType === "Takeaway" ? '<strong class="token-order-service">Takeaway</strong>' : "";
  return `
    <div class="token-page-stack">
      ${departmentGroups
        .map(
          (group, index) => `
            <section class="receipt-copy token-copy token-department-copy${index > 0 ? " token-department-copy--new-page" : ""}${index < departmentGroups.length - 1 ? " token-department-copy--cut" : ""}">
              <div class="receipt-brand token-brand">
                <h3 class="token-shop-name">Ramesh sweets</h3>
                <p class="receipt-kicker token-kicker">TOKEN DEPARTMENT</p>
                <strong class="token-department">${escapeHtml(group.department)}</strong>
                ${group.tagNumber ? `<strong class="token-order-tag">Tag No. ${escapeHtml(group.tagNumber)}</strong>` : takeawayLabel}
                <p class="receipt-muted token-subtitle">
                  ${escapeHtml(order.invoiceId)} ${getTokenPageText(group, index, departmentGroups.length)}
                  <br />${new Date(order.createdAt).toLocaleString("en-IN")}
                </p>
              </div>
              <div class="token-total-wrap">
                <span class="token-total-label">TOTAL BILL</span>
                <strong class="token-total-value">${formatCurrency(order.total)}</strong>
              </div>
              <div class="token-items">
                ${group.items
                  .map(
                    (item) => `
                      <div class="token-item-row">
                        <span>
                          <strong class="token-item-name">${escapeHtml(item.name)}</strong>
                          <em class="token-item-hindi">${escapeHtml(item.hindiName || getDefaultHindiName(item.name))}</em>
                        </span>
                        <strong class="token-item-qty">${formatNumber(item.quantity)} ${escapeHtml(item.unit)}</strong>
                      </div>
                    `
                  )
                  .join("")}
              </div>
            </section>
            ${index < departmentGroups.length - 1 ? '<div class="token-page-break" aria-hidden="true"></div>' : ""}
          `
        )
        .join("")}
    </div>
  `;
}

function getTokenDepartmentGroups(order) {
  const departments = new Map();
  (order.items || []).forEach((item) => {
    const product = state.products.find((productItem) => productItem.id === item.id);
    const department = item.tokenDepartment || product?.tokenDepartment || item.category || product?.category || "Counter";
    // Older dine-in orders stored a single tag for the entire order.
    const tagNumber = order.orderType === "Dine In" ? item.tagNumber ?? order.tagNumber ?? "" : "";
    const enrichedItem = {
      ...item,
      hindiName: item.hindiName || product?.hindiName || getDefaultHindiName(item.name),
      category: item.category || product?.category || "",
      tokenDepartment: department,
    };
    if (!departments.has(department)) {
      departments.set(department, new Map());
    }
    const tags = departments.get(department);
    if (!tags.has(tagNumber)) {
      tags.set(tagNumber, { department, tagNumber, items: [] });
    }
    tags.get(tagNumber).items.push(enrichedItem);
  });

  return [...departments.values()].flatMap((tags) => [...tags.values()]);
}

function getTokenPageText(group, index, total) {
  const pageNumber = group.pageNumber || index + 1;
  const totalPages = group.totalPages || total;
  return totalPages > 1 ? `(${pageNumber}/${totalPages})` : "";
}

function getDefaultHindiName(name) {
  const hindiNames = {
    "kaju katli": "à¤•à¤¾à¤œà¥‚ à¤•à¤¤à¤²à¥€",
    "gulab jamun": "à¤—à¥à¤²à¤¾à¤¬ à¤œà¤¾à¤®à¥à¤¨",
    "rasgulla tin": "à¤°à¤¸à¤—à¥à¤²à¥à¤²à¤¾ à¤Ÿà¤¿à¤¨",
    "motichoor ladoo": "à¤®à¥‹à¤¤à¥€à¤šà¥‚à¤° à¤²à¤¡à¥à¤¡à¥‚",
    "samosa": "à¤¸à¤®à¥‹à¤¸à¤¾",
    "dry fruit box": "à¤¡à¥à¤°à¤¾à¤ˆ à¤«à¥à¤°à¥‚à¤Ÿ à¤¬à¥‰à¤•à¥à¤¸",
  };
  return hindiNames[String(name || "").trim().toLowerCase()] || "";
}

function getPrintKey(order, mode) {
  return JSON.stringify([order.outletId || state.activeOutletId, order.invoiceId, mode]);
}

function updatePrintButtons() {
  const order = state.activeReceiptOrder;
  for (const [mode, label, buttons] of [
    ["bill", "Bill", [elements.printReceipt, elements.confirmationPrint]],
    ["token", "KOT", [elements.printToken, elements.confirmationPrintToken]],
  ]) {
    const used = order && state.usedPrints.has(getPrintKey(order, mode));
    for (const button of buttons) {
      button.hidden = mode === "token" && !state.allowTokenPrint;
      button.disabled = state.printBusy || order?.printOnce !== true || used;
      button.textContent = used ? `${label} Print Used` : order?.printOnce ? `Print ${label}` : "Print Unavailable";
    }
  }
  elements.closeReceipt.disabled = state.printBusy;
  elements.confirmationClose.disabled = state.printBusy;
}

function printActiveReceipt() {
  const dialog = elements.receiptDialog;
  return new Promise((resolve, reject) => {
    function afterPrint() {
      delete dialog.dataset.printAuthorized;
      resolve();
    }
    window.addEventListener("afterprint", afterPrint, { once: true });
    dialog.dataset.printAuthorized = "";
    try {
      window.print();
    } catch (error) {
      window.removeEventListener("afterprint", afterPrint);
      delete dialog.dataset.printAuthorized;
      reject(error);
    }
  });
}

async function printReceiptForMode(mode) {
  const order = state.activeReceiptOrder;
  if (state.printBusy || order?.printOnce !== true || (mode === "token" && !state.allowTokenPrint)) return;
  const key = getPrintKey(order, mode);
  if (state.usedPrints.has(key)) return;

  state.printBusy = true;
  updatePrintButtons();
  try {
    const claimed = await window.PosDb.claimOrderPrint(order.invoiceId, mode, order.outletId || state.activeOutletId);
    state.usedPrints.add(key);
    if (!claimed) {
      window.alert(mode === "bill" ? "This bill's print has already been used." : "This KOT's print has already been used.");
      return;
    }
    elements.confirmationDialog.close();
    if (mode === "bill") {
      showReceipt(order, "bill");
      await printActiveReceipt();
    } else {
      const groups = getTokenDepartmentGroups(order);
      for (const [index, group] of groups.entries()) {
        showReceipt(order, "token", {
          tokenDepartmentGroups: [{ ...group, pageNumber: index + 1, totalPages: groups.length }],
        });
        if (groups.length > 1) {
          await new Promise((resolve) => setTimeout(resolve, index === 0 ? 150 : 400));
        }
        await printActiveReceipt();
      }
      showReceipt(order, "token");
    }
  } catch (error) {
    window.alert(error.message || "Could not print.");
  } finally {
    state.printBusy = false;
    updatePrintButtons();
  }
}

function viewOrderBill(invoiceId) {
  const order = state.orders.find((item) => item.invoiceId === invoiceId);
  if (!order) {
    window.alert("Order not found.");
    return;
  }

  if (elements.confirmationDialog.open) {
    elements.confirmationDialog.close();
  }
  showReceipt(order, "bill", { allowTokenPrint: false });
}

function openOwnerEditOrderDialog(invoiceId) {
  const order = state.orders.find((item) => item.invoiceId === invoiceId);
  if (!order) {
    window.alert("Order not found.");
    return;
  }

  state.editingOrderInvoiceId = invoiceId;
  state.editingOrderRevision = order.updatedAt || null;
  elements.ownerEditOrderInvoiceId.value = invoiceId;
  elements.ownerEditCustomerName.value = order.customerName || "";
  elements.ownerEditPaymentMethod.value = order.paymentMethod;
  const splitOption = [...elements.ownerEditPaymentMethod.options].find(({ value }) => value === "Split Bill");
  if (splitOption) splitOption.disabled = order.paymentMethod !== "Split Bill";
  elements.ownerEditDiscount.value = String(order.discount ?? 0);
  elements.ownerEditTaxRate.value = String(order.taxRate ?? 0);
  elements.ownerEditTaxRate.readOnly = order.gstIncluded === true;
  renderOwnerEditOrderSummary();
  elements.ownerEditOrderDialog.showModal();
}

function closeOwnerEditOrderDialog() {
  if (state.ownerBillBusy) return;
  state.editingOrderInvoiceId = null;
  elements.ownerEditOrderDialog.close();
}

function renderOwnerEditOrderSummary() {
  const order = state.orders.find((item) => item.invoiceId === state.editingOrderInvoiceId);
  if (!order) {
    elements.ownerEditOrderSummary.innerHTML = "";
    return;
  }

  const discount = Number(elements.ownerEditDiscount.value) || 0;
  const taxRate = Number(elements.ownerEditTaxRate.value) || 0;
  const taxableAmount = Math.max(order.subtotal - discount, 0);
  const tax = order.gstIncluded ? getIncludedGstBreakdown(taxableAmount).total : taxableAmount * (taxRate / 100);
  const total = order.gstIncluded ? taxableAmount : taxableAmount + tax;

  elements.ownerEditOrderSummary.innerHTML = `
    <div class="summary-row">
      <span>Subtotal</span>
      <strong>${formatCurrency(order.subtotal)}</strong>
    </div>
    <div class="summary-row">
      <span>Discount</span>
      <strong>${formatCurrency(discount)}</strong>
    </div>
    <div class="summary-row">
      <span>Tax</span>
      <strong>${formatCurrency(tax)}</strong>
    </div>
    <div class="summary-row summary-total">
      <span>New Total</span>
      <strong>${formatCurrency(total)}</strong>
    </div>
  `;
}

function handleOwnerOrderEditSubmit(event) {
  event.preventDefault();
  updateOwnerBill("PATCH", {
    customerName: elements.ownerEditCustomerName.value.trim(),
    paymentMethod: elements.ownerEditPaymentMethod.value,
    discount: Number(elements.ownerEditDiscount.value) || 0,
    taxRate: Number(elements.ownerEditTaxRate.value) || 0,
  });
}

function deleteOwnerBill() {
  const invoiceId = state.editingOrderInvoiceId;
  if (invoiceId && !state.ownerBillBusy &&
      window.confirm(`Delete bill ${invoiceId}? Its items will return to stock and its sale will be removed from totals.`)) {
    updateOwnerBill("DELETE");
  }
}

async function updateOwnerBill(method, values) {
  if (state.role !== "Owner" || state.ownerBillBusy || !state.editingOrderInvoiceId) return;
  const outletId = state.activeOutletId;
  state.ownerBillBusy = true;
  elements.ownerEditOrderForm.inert = true;
  let saved = false;
  try {
    const response = await fetch(`/api/owner/bills/${encodeURIComponent(state.editingOrderInvoiceId)}`, {
      method, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outletId, updatedAt: state.editingOrderRevision, values }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not update bill.");
    if (state.activeOutletId === outletId) {
      state.orders = result.orders;
      state.products = result.products;
    }
    saved = true;
  } catch (error) {
    window.alert(error.message);
  } finally {
    state.ownerBillBusy = false;
    elements.ownerEditOrderForm.inert = false;
  }
  if (saved) {
    closeOwnerEditOrderDialog();
    render();
  }
}

function showConfirmation(order) {
  state.activeReceiptOrder = order;
  state.allowTokenPrint = true;
  updatePrintButtons();
  elements.confirmationContent.innerHTML = `
    <p class="eyebrow">Sale Confirmed</p>
    <h3>Order Completed</h3>
    <div class="summary">
      <div class="summary-row">
        <span>Invoice</span>
        <strong>${escapeHtml(order.invoiceId)}</strong>
      </div>
      <div class="summary-row">
        <span>Customer</span>
        <strong>${escapeHtml(order.customerName || "Walk-in customer")}</strong>
      </div>
      ${renderOrderServiceRows(order, "summary-row")}
      <div class="summary-row">
        <span>Payment</span>
        <strong>${escapeHtml(order.paymentMethod)}</strong>
      </div>
      ${getPaymentBreakdownRows(order)}
      <div class="summary-row">
        <span>Items</span>
        <strong>${order.items.length}</strong>
      </div>
      <div class="summary-row summary-total">
        <span>Total</span>
        <strong>${formatCurrency(order.total)}</strong>
      </div>
    </div>
    <p class="muted">The bill and KOT each have one print attempt, even if printing is canceled.</p>
  `;

  if (elements.receiptDialog.open) {
    elements.receiptDialog.close();
  }
  elements.confirmationDialog.showModal();
}

function getSplitPayments() {
  return {
    Cash: Number(elements.splitCash.value) || 0,
    Card: Number(elements.splitCard.value) || 0,
    UPI: Number(elements.splitUpi.value) || 0,
    Credit: Number(elements.splitCredit.value) || 0,
  };
}


function getPaymentBreakdownText(order) {
  if (!order.paymentBreakdown) {
    return "";
  }

  const details = Object.entries(order.paymentBreakdown)
    .filter(([, amount]) => amount > 0)
    .map(([method, amount]) => `${method}: ${formatCurrency(amount)}`)
    .join(", ");

  return details ? `<br />Split: ${escapeHtml(details)}` : "";
}

function getPaymentBreakdownRows(order) {
  if (!order.paymentBreakdown) {
    return "";
  }

  return Object.entries(order.paymentBreakdown)
    .filter(([, amount]) => amount > 0)
    .map(
      ([method, amount]) => `
      <div class="summary-row muted">
        <span>${escapeHtml(method)}</span>
        <strong>${formatCurrency(amount)}</strong>
      </div>`
    )
    .join("");
}
function syncFormFields() {
  elements.searchInput.value = state.search;
  elements.customerName.value = state.customerName;
  elements.discount.value = state.discount;
  elements.taxRate.value = state.taxRate;
  if (elements.recentOrdersDateFilter) {
    elements.recentOrdersDateFilter.value = state.recentOrdersDateFilter;
  }
  elements.adminDateFilter.value = state.adminDateFilter;
  elements.ownerDateFilter.value = state.ownerDateFilter;
}

function persistState(key, value) {
  window.PosDb.save(key, value, state.activeOutletId).catch((error) => {
    console.error(`Failed to save ${key}`, error);
  });
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatNumber(value) {
  return Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function isToday(isoString) {
  const now = new Date();
  const value = new Date(isoString);
  return (
    value.getDate() === now.getDate() &&
    value.getMonth() === now.getMonth() &&
    value.getFullYear() === now.getFullYear()
  );
}

function getCurrentDateValue() {
  return new Date().toISOString().slice(0, 10);
}

function getOwnerBillDate(value = new Date()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || value === null) return "";
  const parts = Object.fromEntries(ownerBillDateFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function matchesDate(isoString, dateValue) {
  return new Date(isoString).toISOString().slice(0, 10) === dateValue;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}


























