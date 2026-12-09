function formatLedgerBalance(balance, formatAmount) {
  const value = Number(balance || 0);
  const amount = Math.round(Math.abs(value) * 100) / 100;
  if (!amount) return formatAmount(0);
  return `${value < 0 ? "To Take" : "To Give"} ${formatAmount(amount)}`;
}
