import { AnalyticsService } from './analytics.service';

const paper = (day: string | null, tests: any[]) => ({
  documentDate: day ? new Date(day) : null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
  ocrResult: { structuredData: { tests } },
});
const hba1c = (value: string, more = {}) => ({
  parameter: 'HbA1c', value, unit: '%', status: 'HIGH', reference_range: '4.0 - 5.6', confidence: 0.9, ...more,
});

describe('Lab values from the papers', () => {
  const service = (papers: any[]) =>
    new AnalyticsService({ document: { findMany: async () => papers } } as any, {} as any);

  it('orders by the date on the paper, whatever the order of upload', async () => {
    const s = service([paper('2024-05-01', [hba1c('7.8')]), paper('2019-02-03', [hba1c('6.1')])]);
    const { dataPoints } = (await s.getTrends('u', { parameterName: 'hba1c' } as any)) as any;
    expect(dataPoints.map((p: any) => [p.date, p.value])).toEqual([['2019-02-03', '6.1'], ['2024-05-01', '7.8']]);
  });

  it('counts the same report once and keeps the clearer reading', async () => {
    const s = service([paper('2024-05-01', [hba1c('7.3', { confidence: 0.4 })]), paper('2024-05-01', [hba1c('7.8')])]);
    const { dataPoints } = (await s.getTrends('u', { parameterName: 'HbA1c' } as any)) as any;
    expect(dataPoints.map((p: any) => p.value)).toEqual(['7.8']);
  });

  it('leaves out doubtful values and other units', async () => {
    const s = service([
      paper('2020-01-01', [hba1c('43', { unit: 'mmol/mol' })]),
      paper('2021-01-01', [hba1c('78', { status: 'NEEDS_VERIFICATION' })]),
      paper('2024-01-01', [hba1c('7.8')]),
    ]);
    const { dataPoints } = (await s.getTrends('u', { parameterName: 'HbA1c' } as any)) as any;
    expect(dataPoints.map((p: any) => p.value)).toEqual(['7.8']);
  });

  it('puts an earlier value printed on a newer paper on its own day', async () => {
    const tests = [hba1c('7.1', { date: '2022-06-14' })];
    const history = [hba1c('6.2', { date: '2020-05-03' })];
    const s = service([
      { ...paper('2022-06-14', []), ocrResult: { structuredData: { tests, history } } },
      paper('2020-05-03', [hba1c('6.2')]),
    ]);
    const { dataPoints } = (await s.getTrends('u', { parameterName: 'HbA1c' } as any)) as any;
    expect(dataPoints.map((p: any) => [p.date, p.value])).toEqual([['2020-05-03', '6.2'], ['2022-06-14', '7.1']]);
  });

  it('counts only the newest value of each test', async () => {
    const s = service([paper('2020-01-01', [hba1c('7.8')]), paper('2024-01-01', [hba1c('5.2', { status: 'NORMAL' })])]);
    expect(await s.latestLabs('u')).toEqual({ total: 1, abnormal: 0, names: [] });
  });
});
