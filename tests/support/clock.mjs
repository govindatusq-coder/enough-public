// Tests written around a fixed day ("Camp is on 10 November", NOW = 3 November 2026) read dates without a year the way
// the app does: from today. Some of that reading takes today from the clock rather than from the test, so on the real
// calendar those dates roll into the next year. This moves the clock to the test's own day for that test file only.
// Time still moves forward from there, so records saved one after another keep their order. Nothing in lib/ changes.
const Real=globalThis.Date;
export function pinClock(at){
 const offset=new Real(at).getTime()-Real.now();
 class Pinned extends Real{
  constructor(...a){if(a.length)super(...a);else super(Real.now()+offset);}
  static now(){return Real.now()+offset;}
 }
 globalThis.Date=Pinned;
}
