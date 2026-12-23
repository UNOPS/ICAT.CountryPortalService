import { NotFoundException } from '@nestjs/common';
import { ReportController } from './report.controller';

describe('GET report/chartDataImage/:img', () => {
  const get = (img: string) =>
    ReportController.prototype.getChartDownlordDataImage.call({}, { set: jest.fn() }, img);

  it.each(['../package.json', '../../etc/passwd', 'chart.png', 'chart_1.png/../../x', 'chart_1.png\n'])(
    'rejects %j',
    async (img) => {
      await expect(get(img)).rejects.toBeInstanceOf(NotFoundException);
    },
  );

  it('accepts a generated chart name', async () => {
    const file = await get('chart_1700000000000.png');
    file.getStream().on('error', () => undefined);
    expect(file).toBeDefined();
  });
});
