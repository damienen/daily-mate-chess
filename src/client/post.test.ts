import { expect, test } from 'vitest';
import { readPost } from './post';

const good = { n: 5, fen: '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27', side: 'w', par: 3 };

test('readPost accepts well-formed post data only', () => {
  expect(readPost(good)).toEqual(good);
  expect(readPost(undefined)).toBeNull();
  expect(readPost('x')).toBeNull();
  expect(readPost({ ...good, n: -1 })).toBeNull();
  expect(readPost({ ...good, n: 1.5 })).toBeNull();
  expect(readPost({ ...good, side: 'x' })).toBeNull();
  expect(readPost({ ...good, par: NaN })).toBeNull();
  expect(readPost({ ...good, par: 2.5 })).toBeNull();
  expect(readPost({ ...good, par: 0 })).toBeNull();
  expect(readPost({ ...good, par: 21 })).toBeNull();
  expect(readPost({ ...good, fen: '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP w - - 0 27' })).toBeNull();
  expect(readPost({ ...good, fen: '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/9 w - - 0 27' })).toBeNull();
});
