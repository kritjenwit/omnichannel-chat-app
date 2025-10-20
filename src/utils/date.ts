import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(timezone);
dayjs.extend(utc);

dayjs.tz.setDefault('Asia/Bangkok');

export const date = {
  now(): string {
    return dayjs().toISOString();
  },
};
