import { evalExpr, hasOp } from './amount-pad';

describe('evalExpr', () => {
  it('handles plain numbers and empty input', () => {
    expect(evalExpr('')).toBe(0);
    expect(evalExpr('1446')).toBe(1446);
    expect(evalExpr('12.5')).toBe(12.5);
  });
  it('applies × ÷ before + −', () => {
    expect(evalExpr('100+50×2')).toBe(200);
    expect(evalExpr('1000−200÷4')).toBe(950);
  });
  it('ignores a trailing operator and guards ÷0', () => {
    expect(evalExpr('500+')).toBe(500);
    expect(evalExpr('5÷0')).toBe(0);
  });
  it('detects operators', () => {
    expect(hasOp('12+3')).toBe(true);
    expect(hasOp('123')).toBe(false);
  });
});
