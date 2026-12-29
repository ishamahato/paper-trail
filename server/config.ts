// The assignment's business date. Override it with PAPERTRAIL_TODAY (YYYY-MM-DD).
export const TODAY = process.env.PAPERTRAIL_TODAY ?? '2027-01-11';

if (!/^\d{4}-\d{2}-\d{2}$/.test(TODAY)
    || Number.isNaN(Date.parse(TODAY))
    || new Date(TODAY).toISOString().slice(0, 10) !== TODAY) {
  throw new Error('PAPERTRAIL_TODAY must be a valid YYYY-MM-DD date.');
}
