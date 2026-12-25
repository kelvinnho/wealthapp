const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { IDBFactory } = require('fake-indexeddb');

function memory() {
  const data = new Map();
  return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) };
}
async function app({ indexedDB = new IDBFactory(), localStorage = memory(), fetch, clock } = {}) {
  const scope = { indexedDB, localStorage, navigator: {}, crypto: require('node:crypto').webcrypto,
    TextEncoder, TextDecoder, atob, btoa, fetch };
  if (clock) {
    scope.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : [clock.date + 'T12:00:00'])); }
      static now() { return new this().getTime(); }
    };
  }
  scope.window = scope;
  vm.createContext(scope);
  for (const name of ['store','cloud']) vm.runInContext(fs.readFileSync('js/' + name + '.js', 'utf8'), scope);
  const store = scope.WealthStore;
  await store.ready;
  return {store, cloud:scope.WealthCloud, localStorage};
}
const account = (s,name,currency,initialAmount=0,type='BANK') => s.addAccount({name,currency,initialAmount,type});
const balance = (s,a) => s.getState().accounts.find(x=>x.id===a.id).balances[0].amount;
const init = s => s.completeOnboarding('MOP',false);
const expense = (s,a,amount,title) => s.addTransaction({type:'EXPENSE',accountId:a.id,balanceId:a.balances[0].id,amount,currency:a.balances[0].currency,title});

test('expense defaults use recurring local times across midnight, then the most recent eligible expense', async () => {
  const {store} = await app();
  init(store);
  const state = store.getState();
  const food = {categoryId:'cat_food', subCategoryId:'sub_food_6'};
  const transit = {categoryId:'cat_transport', subCategoryId:'sub_tr_3'};
  const row = (date, time, selection, extra = {}) => ({type:'EXPENSE', date, time, ...selection, ...extra});
  const rows = [
    row('2026-12-10','23:50',food), row('2026-12-09','00:20',food),
    row('2026-12-11','21:00',transit), row('2026-12-11','00:18',transit), row('2026-12-11','00:19',transit),
    row('2026-12-12','00:25',transit), row('2026-12-12','00:03',transit,{type:'INCOME'}),
    row('2026-12-12','00:08',transit,{subCategoryId:'deleted'}),
    row('2026-12-12','00:09',transit,{categoryId:'deleted'}),
    row('2026-12-12','00:10',transit,{note:'週期預約支出',budgetScope:'BOTH'})
  ];
  const suggest = (time, transactions) => ({...store.suggestExpenseCategory('2026-12-12',time,{...state,transactions})});
  assert.deepEqual(suggest('00:19',rows),food);
  assert.deepEqual(suggest('12:00',rows),transit);
  assert.deepEqual(suggest('00:19',rows.slice(2)),transit);
  assert.deepEqual(suggest('00:19',[row('2026-12-01','',transit)]),transit);
  assert.deepEqual(suggest('00:19',[row('2026-01-01','00:15',food),row('2026-01-03','23:55',food),row('2026-12-11','21:00',transit)]),transit);
  assert.deepEqual(suggest('00:19',[]),{categoryId:'cat_food',subCategoryId:'sub_food_1'});
  assert.equal(store.resolveEffectivePoolId(food.categoryId,food.subCategoryId,state),'pool_household');
});

test('annual pool limits round-trip and apply only to annual reports; old monthly limits keep their meaning', async () => {
  const {store} = await app();
  init(store);
  const pool = store.addPool({name:'Example annual goal',limitPeriod:'YEAR',annualLimit:12000.56});
  const limit = store.getPoolLimitForPeriod;
  assert.equal(limit(pool,'MONTH'),0);
  assert.equal(limit(pool,'CUSTOM',365),0);
  assert.equal(limit(pool,'YEAR'),12000.56);
  const backup = JSON.parse(store.exportJSON());
  const legacy = backup.pools.find(p => p.id === 'pool_liquid');
  delete legacy.limitPeriod;
  delete legacy.annualLimit;
  legacy.monthlyLimit = 300;
  await store.importJSON(JSON.stringify(backup));
  const current = id => store.getState().pools.find(p => p.id === id);
  assert.equal(limit(current(pool.id),'YEAR'),12000.56);
  assert.equal(limit(current(legacy.id),'MONTH'),300);
  assert.equal(limit(current(legacy.id),'CUSTOM',15),150);
  assert.equal(limit(current(legacy.id),'YEAR'),3600);
  store.updatePool(legacy.id,{limitPeriod:'YEAR',annualLimit:5000});
  store.updatePool(legacy.id,{name:'Renamed'});
  assert.equal(current(legacy.id).monthlyLimit,null);
  assert.equal(limit(current(legacy.id),'YEAR'),5000);
  store.updatePool(legacy.id,{annualLimit:0});
  assert.equal(limit(current(legacy.id),'YEAR'),0);
  store.updatePool(legacy.id,{limitPeriod:'MONTH',monthlyLimit:250});
  assert.equal(current(legacy.id).annualLimit,null);
  assert.equal(limit(current(legacy.id),'YEAR'),3000);
  await store.flush();
});

test('foreign-currency settlements, wallet funding and precision preserve net worth', async () => {
  const {store:s}=await app(); init(s);
  const bank=account(s,'Bank','MOP',2000), wallet=account(s,'Wallet','USD',0,'EWALLET');
  const loan=s.addTransaction({type:'RECEIVABLE',accountKind:'ACCOUNT',accountId:bank.id,balanceId:bank.balances[0].id,
    amount:100,currency:'USD',settledAmount:803,settledCurrency:'MOP'});
  const settle=s.settleLoan(loan.id,'ACCOUNT',bank.id,bank.balances[0].id);
  assert.equal(settle.settledAmount,803);assert.equal(settle.settledCurrency,'MOP');assert.equal(balance(s,bank),2000);
  s.deleteTransaction(settle.id);assert.equal(balance(s,bank),1197);s.deleteTransaction(loan.id);
  const topup=s.topUpEWallet(bank.id,bank.balances[0].id,wallet.id,wallet.balances[0].id,100);
  assert.equal(balance(s,bank),1197);assert.equal(balance(s,wallet),100);s.deleteTransaction(topup.id);
  s.setBaseCurrency('USD');assert.equal(s.convertToBase(10000,'JPY'),66);
  s.updateFxRate('JPY',0.006123);assert.equal(s.convertToBase(10000,'JPY'),61.23);
  await s.flush();
});

async function cardFixture({day=31, date='2026-12-24', firstCurrency='MOP'}={}) {
  const clock = {date};
  const indexedDB = new IDBFactory();
  const {store:s} = await app({clock,indexedDB});
  init(s);
  const a = account(s,'Source',firstCurrency,500);
  const b = account(s,'Main','MOP',300);
  const [p,q] = s.getState().pools;
  const link = (pool,bank) => s.updatePool(pool.id,{settlementAccountId:bank.id,settlementBalanceId:bank.balances[0].id});
  link(p,a);
  const card = s.addCard({name:'Card',currency:'MOP',statementDay:day,dueDay:5,
    autoPayAccountId:b.id,autoPayBalanceId:b.balances[0].id});
  const charge = (date,amount,pool=p,extra={}) => s.addTransaction({accountKind:'CARD',accountId:card.id,
    type:'EXPENSE',currency:'MOP',date,amount,poolId:pool.id,...extra});
  const fund = (amt,from=a,bucket='UNBILLED') => s.executeCardReimbursements([{cardId:card.id,bucket,
    fromAccountId:from.id,fromBalanceId:from.balances[0].id,toAccountId:b.id,toBalanceId:b.balances[0].id,amountInCardCur:amt}]);
  const pay = (amount,mode='BILLED_FIRST') => s.payCardBill(card.id,[{amount,fromAccountId:b.id,fromBalanceId:b.balances[0].id}],mode);
  const remaining = (store=s) => ['BILLED','UNBILLED','ALL'].map(k=>store.getCardSettlementPlan(card.id,k).totalInboundRemaining);
  return {s,clock,indexedDB,a,b,p,q,link,card,charge,fund,pay,remaining};
}

test('P0 closing keeps a fully funded future statement reimbursed', async () => {
  const {s,clock,indexedDB,a,b,card,charge,fund,pay,remaining}=await cardFixture();
  charge('2026-12-24',30);
  charge('2027-01-03',80);
  assert.equal(fund(110),1);
  const transfer=s.getState().transactions[0].id;
  clock.date='2026-12-31';
  for(let i=0;i<2;i++){
    s.syncCardCycles();
    const current=s.getState().cards[0];
    assert.deepEqual([current.billed,current.unbilled],[30,80]);
    assert.deepEqual(remaining(),[0,0,0]);
    assert.deepEqual([balance(s,a),balance(s,b)],[390,410]);
  }
  pay(15);
  const payment=s.getState().transactions[0];
  assert.equal(payment.reimbursementUses[0].id,transfer);
  assert.equal(payment.reimbursementUses[0].amount,15);
  assert.deepEqual(remaining(),[0,0,0]);
  s.deleteTransaction(payment.id);
  await s.flush();
  const {store:again}=await app({clock,indexedDB});
  assert.deepEqual(remaining(again),[0,0,0]);
  assert.deepEqual([balance(again,a),balance(again,b)],[390,410]);
  again.deleteTransaction(transfer);
  assert.deepEqual(remaining(again),[30,80,110]);
  assert.deepEqual([balance(again,a),balance(again,b)],[500,300]);
  await again.flush();
});

test('P0 partial funding stays distinct across pools, currencies, payment priority and reversal',async()=>{
  const {s,clock,a,b,q,link,charge,fund,pay,remaining}=await cardFixture({firstCurrency:'HKD'});
  const c=account(s,'Other','MOP',500);
  link(q,c);
  charge('2026-12-24',30);
  charge('2027-01-03',80);
  charge('2027-01-04',20.15,q);
  fund(50);
  fund(10.05,c,'ALL');
  const cash=balance(s,a);
  clock.date='2026-12-31';
  s.syncCardCycles();
  assert.deepEqual(remaining(),[0,70.1,70.1]);
  pay(25,'UNBILLED_FIRST');
  const payment=s.getState().transactions[0];
  assert.equal(payment.reimbursementUses[0].amount,20);
  assert.deepEqual(remaining(),[0,65.1,65.1]);
  s.deleteTransaction(payment.id);
  assert.deepEqual(remaining(),[0,70.1,70.1]);
  assert.deepEqual([balance(s,a),balance(s,b),balance(s,c)],[cash,360.05,489.95]);
  await s.flush();
});

// Generated with r16 cfcb2fe. Only unrelated demo metadata and unused accounts were trimmed.
const legacyCard = () => JSON.parse(fs.readFileSync(process.env.WEALTH_R16_FIXTURE || 'test/card-r16.json','utf8'));
for (const route of ['startup','import']) {
  test('P0 r16 review and reversible upgrade via '+route, async()=>{
    const raw=legacyCard();
    const clock={date:'2026-12-25'};
    const localStorage=memory();
    const indexedDB=new IDBFactory();
    if(route==='startup') localStorage.setItem('wealth_pwa_state_v19',JSON.stringify(raw));
    const {store:s}=await app({clock,localStorage,indexedDB});
    if(route==='import') {init(s);await s.importJSON(JSON.stringify(raw));}
    await s.flush();
    const card=raw.cards[0], id=raw.transactions[0].id;
    const totals=store=>[store.getState().cards[0].billed,store.getState().cards[0].unbilled];
    assert.deepEqual(totals(s),[0,100]);
    const [review]=s.getCardReviews(card.id);
    assert.deepEqual([review.amount,review.original,review.end,review.due],[100,'UNBILLED','2026-12-17','2027-01-05']);
    const snapshot=await s.readCardUpgrade();
    assert.deepEqual(JSON.parse(JSON.stringify(snapshot)),raw);
    const end=route==='startup'?review.end:review.recorded;
    s.resolveCardReview(id,end);
    const expected=route==='startup'?[100,0]:[0,100];
    assert.deepEqual(totals(s),expected);
    s.syncCardCycles();
    await s.flush();
    const {store:again}=await app({clock,localStorage,indexedDB});
    assert.deepEqual(totals(again),expected);
    assert.equal(again.getCardReviews(card.id).length,0);
    assert.equal(again.getState().transactions[0].id,id);
    assert.equal(again.getState().transactions.length,1);
    for(const bank of raw.accounts) assert.equal(balance(again,bank),bank.balances[0].amount);
    await again.flush();
  });
}

test('P0 partial payment protects a legacy review until the payment is reversed',async()=>{
  const clock={date:'2026-12-25'};
  const {store:s}=await app({clock});init(s);
  const raw=legacyCard();
  await s.importJSON(JSON.stringify(raw));
  const card=raw.cards[0],id=raw.transactions[0].id;
  s.payCardBill(card.id,[{amount:30,fromAccountId:card.autoPayAccountId,fromBalanceId:card.autoPayBalanceId}],'UNBILLED_FIRST');
  const payment=s.getState().transactions[0];
  assert.equal(s.getCardReviews(card.id)[0].amount,70);
  assert.throws(()=>s.resolveCardReview(id,'2026-12-17'),/還款/);
  assert.equal(s.getState().cards[0].unbilled,70);
  s.deleteTransaction(payment.id);
  s.resolveCardReview(id,'2026-12-17');
  assert.equal(s.getState().cards[0].billed,100);
  await s.flush();
});

test('P1 oldest unpaid date, distinct balances, refund, payment and reversal',async()=>{
  const {s,card,clock,charge,pay}=await cardFixture({day:17});
  charge('2026-12-12',100);
  charge('2026-12-20',40);
  clock.date='2027-01-17';
  s.syncCardCycles();
  const cycle=()=>s.getCreditCardCycle(s.getState().cards[0],'BILLED');
  const dues=()=>Array.from(cycle().statements,row=>[row.due,row.amount]);
  assert.equal(cycle().due,'2027-01-05');
  assert.equal(cycle().countdownText,'已逾期 12 天');
  assert.deepEqual(dues(),[['2027-01-05',100],['2027-02-05',40]]);
  pay(40);
  assert.deepEqual(dues(),[['2027-01-05',60],['2027-02-05',40]]);
  pay(60);
  assert.equal(cycle().due,'2027-02-05');
  s.deleteTransaction(s.getState().transactions[0].id);
  const refund=charge('2026-12-16',10,undefined,{type:'INCOME'});
  assert.deepEqual(dues(),[['2027-01-05',50],['2027-02-05',40]]);
  s.deleteTransaction(refund.id);
  assert.deepEqual(dues(),[['2027-01-05',60],['2027-02-05',40]]);
  s.updateCard(card.id,{billed:110});
  assert.equal(cycle().unknownAmount,10);
  await s.flush();
});

test('P1 an unverified opening balance does not inherit a made-up deadline',async()=>{
  const {s,card}=await cardFixture({day:17});
  s.updateCard(card.id,{billed:100});
  const info=s.getCreditCardCycle(s.getState().cards[0],'BILLED');
  assert.equal(info.unknownAmount,100);
  assert.equal(info.due,null);
  assert.match(info.countdownText,/核對/);
  await s.flush();
});

test('P1 prepaid later charges do not displace a delinquent balance after closing',async()=>{
  const {s,clock,charge,pay,card}=await cardFixture({day:17});
  const old=charge('2026-12-12',100);
  const next=charge('2026-12-20',40);
  pay(40,'UNBILLED_FIRST');
  const payment=s.getState().transactions[0];
  clock.date='2027-01-17';
  s.syncCardCycles();
  const outstanding=()=>s.getCardPoolBreakdown(card.id,'BILLED').outstanding;
  assert.equal(outstanding().get(old.id),100);
  assert.equal(outstanding().has(next.id),false);
  s.deleteTransaction(payment.id);
  assert.equal(outstanding().get(next.id),40);
  await s.flush();
});

test('P1 changing card dates keeps confirmed periods and requires review for ambiguous open charges',async()=>{
  for (const [date,day,change,expected] of [
    ['2026-12-29',28,31,'2026-12-28'],['2028-02-18',17,28,'2028-02-17'],['2028-02-29',29,31,'2028-02-29']
  ]) {
    const {s,card,charge}=await cardFixture({day,date});
    const closed=charge(expected,75);
    const manual=charge(date,23,undefined,{billingManual:true,billingStatement:s.cardMonthEnd(card,date,1)});
    const originalDue=closed.billingDue;
    s.updateCard(card.id,{statementDay:change,dueDay:13});
    const find=id=>s.getState().transactions.find(t=>t.id===id);
    assert.equal(find(closed.id).billingStatement,expected);
    assert.equal(find(closed.id).billingDue,originalDue);
    assert.ok(!find(closed.id).billingReview);
    assert.equal(find(manual.id).billingStatement,manual.billingStatement);
    assert.equal(find(manual.id).billingDue,manual.billingDue);
    await s.flush();
  }
  const {s,charge,card}=await cardFixture({day:28,date:'2026-12-24'});
  const tx=charge('2026-12-12',50);
  s.updateCard(card.id,{statementDay:17});
  assert.equal(s.getState().transactions[0].billingStatement,tx.billingStatement);
  assert.equal(s.getCardReviews(card.id)[0].end,'2026-12-17');
  await s.flush();
});

test('P1 review list includes old charges beyond first 30 and preserves flags on edits',async()=>{
  const {store:s}=await app({clock:{date:'2026-12-25'}});init(s);
  const raw=legacyCard();
  await s.importJSON(JSON.stringify(raw));
  const id=raw.transactions[0].id,cardId=raw.cards[0].id;
  for(let i=0;i<35;i++) s.addTransaction({type:'EXPENSE',accountId:cardId,accountKind:'CARD',amount:1,date:'2026-12-24'});
  assert.equal(s.getCardReviews(cardId)[0].id,id);
  s.updateTransaction(id,{note:'still pending'});
  assert.equal(s.getCardReviews(cardId)[0].id,id);
  assert.throws(()=>s.updateTransaction(id,{date:'2026-12-11'}),/確認/);
  assert.equal(s.getCardReviews(cardId)[0].id,id);
  await s.flush();
});

test('P1 combined payment rejects a stale quote, a missing bank and a repeated submission atomically',async()=>{
  const {s,a,b,card,charge}=await cardFixture();
  charge('2026-12-24',30);
  const route={cardId:card.id,bucket:'UNBILLED',amountInCardCur:30,fromAccountId:a.id,
    fromBalanceId:a.balances[0].id,toAccountId:b.id,toBalanceId:b.balances[0].id};
  const pay={amount:30,fromAccountId:b.id,fromBalanceId:b.balances[0].id};
  const submit=(bank,expected)=>s.settleCardWithReimbursements(card.id,'UNBILLED',[route],bank,'UNBILLED_FIRST',expected);
  const before=s.getState();
  submit({...pay,fromAccountId:'missing'},before);
  assert.deepEqual([balance(s,a),balance(s,b)],[500,300]);
  assert.equal(s.getState().transactions.length,1);
  s.updateCard(card.id,{dueDay:8});
  assert.equal(submit(pay,before).payCount,0);
  const current=s.getState();
  assert.equal(submit(pay,current).payCount,1);
  assert.equal(submit(pay,current).payCount,0);
  assert.deepEqual([balance(s,a),balance(s,b)],[470,300]);
  assert.equal(s.getState().transactions.length,3);
  await s.flush();
});

test('P1 a delayed posting cannot divert payment from the earlier due statement',async()=>{
  const {s,charge,pay,card}=await cardFixture({day:17,date:'2027-01-20'});
  const delayed=charge('2026-12-16',25,undefined,{billingStatement:'2027-01-17',billingManual:true});
  const normal=charge('2026-12-17',30);
  pay(30);
  const due=s.getCardPoolBreakdown(card.id,'BILLED').outstanding;
  assert.equal(due.has(normal.id),false);
  assert.equal(due.get(delayed.id),25);
  assert.equal(s.getCreditCardCycle(s.getState().cards[0],'BILLED').due,'2027-02-05');
  await s.flush();
});

test('P1 r17 missing deadlines stay unconfirmed across restart and can be verified',async()=>{
  const clock={date:'2027-01-17'};
  const indexedDB=new IDBFactory();
  const {store:s}=await app({clock,indexedDB});init(s);
  const raw=legacyCard();
  raw.meta.appVersion='Stage 6 r17';
  Object.assign(raw.cards[0],{lastBillingClose:'2026-12-17',billed:100,unbilled:0});
  Object.assign(raw.transactions[0],{billingBucket:'BILLED',billingStatement:'2026-12-17'});
  await s.importJSON(JSON.stringify(raw));
  const cardId=raw.cards[0].id;
  assert.equal(s.getCardReviews(cardId)[0].amount,100);
  assert.equal(s.getCreditCardCycle(s.getState().cards[0],'BILLED').due,null);
  const {store:again}=await app({clock,indexedDB});
  const review=again.getCardReviews(cardId)[0];
  assert.equal(review.due,'2027-01-05');
  again.resolveCardReview(review.id,review.end,true);
  assert.equal(again.getCreditCardCycle(again.getState().cards[0],'BILLED').daysToDue,-12);
  assert.equal(again.getCardReviews(cardId).length,0);
  await again.flush();
});

test('P0 reviewing a policy card charge moves only the card balance',async()=>{
  const raw=legacyCard(), clock={date:'2026-12-25'};
  const {store:s}=await app({clock});init(s);
  raw.investments=[{id:'test-policy',name:'Test',type:'INSURANCE',principal:15,currentValue:20,currency:'MOP'}];
  Object.assign(raw.transactions[0],{type:'POLICY_CONTRIB',linkedPolicyId:'test-policy',cashPaidSettled:100,policyPrincipalDelta:100});
  await s.importJSON(JSON.stringify(raw));
  const before=JSON.stringify(s.getState().investments);
  s.resolveCardReview(raw.transactions[0].id,'2026-12-17');
  assert.equal(s.getState().cards[0].billed,100);
  assert.equal(JSON.stringify(s.getState().investments),before);
  await s.flush();
});

test('P0 correcting a funded legacy purchase carries the same reimbursement into the confirmed statement',async()=>{
  const {s,card,charge,fund,remaining,a,b}=await cardFixture({day:17,date:'2026-12-12'});
  const tx=charge('2026-12-12',100);
  fund(100);
  const raw=JSON.parse(s.exportJSON());
  delete raw.cards[0].lastBillingClose;
  delete raw.transactions[0].cardReimbursement.chargeIds;
  delete raw.transactions[1].billingStatement;
  delete raw.transactions[1].billingDue;
  const {store:restored}=await app({clock:{date:'2026-12-25'}});
  await restored.importJSON(JSON.stringify(raw));
  restored.resolveCardReview(tx.id,'2026-12-17');
  assert.deepEqual(remaining(restored),[0,0,0]);
  assert.deepEqual([balance(restored,a),balance(restored,b)],[400,400]);
  assert.equal(restored.getState().cards[0].id,card.id);
  await restored.flush();
  await s.flush();
});

test('card statement calendar clamps each month independently, including leap days and New Year', async () => {
  const {store:s} = await app({clock:{date:'2026-12-24'}});
  init(s);
  const card = s.addCard({name:'Calendar', statementDay:31, dueDay:30});
  assert.equal(card.statementDay,31);
  assert.equal(card.dueDay,30);
  for (const [today, start, end, due, next] of [
    ['2026-02-28','2026-02-01','2026-02-28','2026-03-30','2026-03-31'],
    ['2028-02-28','2028-01-01','2028-01-31','2028-02-29','2028-02-29'],
    ['2028-03-01','2028-02-01','2028-02-29','2028-03-30','2028-03-31'],
    ['2026-04-30','2026-04-01','2026-04-30','2026-05-30','2026-05-31'],
    ['2026-12-31','2026-12-01','2026-12-31','2027-01-30','2027-01-31']
  ]) {
    const cycle = s.getCreditCardCycle(card,'BILLED',today);
    assert.deepEqual([cycle.start,cycle.end,cycle.due,cycle.unbilled.end],[start,end,due,next]);
    assert.equal(s.getAutoCardBillingBucket(card,end,today),'BILLED');
    assert.equal(s.getAutoCardBillingBucket(card,cycle.unbilled.start,today),'UNBILLED');
  }
  s.updateCard(card.id,{statementDay:29,dueDay:31});
  const edited = s.getState().cards[0];
  assert.equal(edited.statementDay,29);
  assert.equal(edited.dueDay,31);
  assert.equal(s.getCreditCardCycle(edited,'BILLED','2026-02-28').due,'2026-03-31');
  await s.flush();
});

test('17th closing: late purchases, backdating, legacy reconciliation, partial repayment and restart', async () => {
  const clock = {date:'2026-12-24'};
  const indexedDB = new IDBFactory();
  const {store:s}=await app({clock,indexedDB});
  init(s);
  const bank=account(s,'Bank','MOP',800);
  const card=s.addCard({name:'Card',statementDay:17,dueDay:5});
  const {billed,unbilled}=s.getCreditCardCycle(card);
  assert.deepEqual([billed.start,billed.end,billed.due],['2026-11-18','2026-12-17','2027-01-05']);
  assert.deepEqual([unbilled.start,unbilled.end,unbilled.due],['2026-12-18','2027-01-17','2027-02-05']);
  const charge=(date,amount)=>s.addTransaction({type:'EXPENSE',date,accountKind:'CARD',accountId:card.id,
    currency:'HKD',amount,settledAmount:amount+1,settledCurrency:'MOP'});
  const early=charge('2026-12-17',99);
  const late=charge('2026-12-23',13);
  assert.equal(early.billingStatement,'2026-12-17');
  assert.equal(late.billingStatement,'2027-01-17');
  assert.equal(s.closeCardStatement(card.id),0);
  const legacy=JSON.parse(s.exportJSON());
  delete legacy.cards[0].lastBillingClose;
  for (const tx of legacy.transactions) delete tx.billingStatement;
  legacy.transactions[0].billingBucket='BILLED';
  Object.assign(legacy.cards[0],{billed:114,unbilled:0});
  await s.importJSON(JSON.stringify(legacy));
  const totals=()=>[s.getState().cards[0].billed,s.getState().cards[0].unbilled];
  assert.deepEqual(totals(),[114,0]);
  assert.equal(s.getState().transactions[0].billingReview,true);
  s.updateTransaction(late.id,{billingStatement:'2027-01-17'});
  assert.deepEqual(totals(),[100,14]);
  assert.equal(s.getState().transactions.length,2);
  assert.equal(s.getState().transactions[0].settledAmount,14);
  const pay=(amount,mode)=>s.payCardBill(card.id,[{amount,fromAccountId:bank.id,fromBalanceId:bank.balances[0].id}],mode);
  pay(5,'UNBILLED_FIRST');
  const payment=s.getState().transactions[0];
  s.updateCardSettlementTx(payment.id,{amount:5,note:'unchanged'});
  assert.deepEqual(totals(),[100,9]);
  assert.throws(()=>s.updateTransaction(late.id,{billingStatement:'2026-12-17'}),/還款/);
  assert.deepEqual(totals(),[100,9]);
  assert.equal(balance(s,bank),795);
  pay(100,'BILLED_FIRST');
  charge('2027-01-18',19);
  await s.flush();
  clock.date='2027-01-20';
  const {store:again}=await app({clock,indexedDB});
  const after=()=>[again.getState().cards[0].billed,again.getState().cards[0].unbilled];
  assert.deepEqual(after(),[9,20]);
  again.syncCardCycles();
  assert.deepEqual(after(),[9,20]);
  again.deleteTransaction(payment.id);
  assert.deepEqual(after(),[14,20]);
  assert.equal(balance(again,bank),700);
  assert.equal(again.getState().transactions.find(t=>t.id===early.id).billingStatement,'2026-12-17');
  await again.flush();
});

test('an early payment covering two statements keeps its split through closing and reversal', async () => {
  const clock = {date:'2026-12-24'};
  const {store:s} = await app({clock});
  init(s);
  const bank = account(s,'Bank','MOP',500);
  const card = s.addCard({name:'Two periods',statementDay:31,dueDay:20});
  const charge = (date,amount) => s.addTransaction({type:'EXPENSE',accountKind:'CARD',accountId:card.id,
    amount,currency:'MOP',date});
  charge('2026-12-24',30);
  charge('2027-01-03',80);
  s.payCardBill(card.id,[{amount:50,fromAccountId:bank.id,fromBalanceId:bank.balances[0].id}],'UNBILLED_FIRST');
  clock.date = '2026-12-31';
  s.syncCardCycles();
  const payment = s.getState().transactions[0];
  const totals = () => [s.getState().cards[0].billed,s.getState().cards[0].unbilled];
  assert.deepEqual([payment.billedApplied,payment.unbilledApplied],[30,20]);
  assert.deepEqual(totals(),[0,60]);
  s.deleteTransaction(payment.id);
  assert.deepEqual(totals(),[30,80]);
  assert.equal(balance(s,bank),500);
  clock.date = '2027-03-13';
  s.syncCardCycles();
  assert.deepEqual(totals(),[110,0]);
  await s.flush();
});

test('paid card charges stay settled through later cycles, partial payments and reversal',async()=>{
  const clock = {date:'2026-11-10'};
  const {store:s}=await app({clock});init(s);
  const bank=account(s,'Bank','MOP',1000),card=s.addCard({name:'Card',currency:'MOP'});
  const [one,two]=s.getState().pools;
  function charge(pool,amount,bucket='UNBILLED'){s.addTransaction({type:'EXPENSE',accountKind:'CARD',accountId:card.id,
    amount,currency:'MOP',billingBucket:bucket,poolId:pool.id})}
  function pay(amount){s.payCardBill(card.id,[{amount,fromAccountId:bank.id,fromBalanceId:bank.balances[0].id}],'BILLED_FIRST')}
  const totals=()=>Object.fromEntries(s.getCardPoolBreakdown(card.id,'BILLED').pools.map(p=>[p.poolId,p.amount]));
  charge(one,100);
  clock.date = '2026-11-15';
  assert.equal(s.closeCardStatement(card.id),100);
  pay(100);
  clock.date = '2026-11-16';
  charge(two,100);
  clock.date = '2026-12-15';
  assert.equal(s.closeCardStatement(card.id),100);
  assert.deepEqual(totals(),{[two.id]:100});pay(40);assert.deepEqual(totals(),{[two.id]:60});
  s.deleteTransaction(s.getState().transactions[0].id);assert.deepEqual(totals(),{[two.id]:100});await s.flush();
});

test('broker holdings are scoped and the same statement updates one snapshot',async()=>{
  const {store:s}=await app();init(s);
  const [a,b]=['A','B'].map(n=>account(s,n,'USD',0,'BROKER'));
  const statement=(id,shares)=>s.parseBrokerSyncPayload({broker:'DEMO',accountRef:id,statementDate:'2024-01-31',
    positions:[{ticker:'DEMO',shares,costBasis:10*shares,marketValue:12*shares,currency:'USD'}]});
  s.applyBrokerSync(statement('A',10),{brokerAccountId:a.id});
  const bStmt=statement('B',3);
  assert.equal(s.previewBrokerSync(bStmt,b.id).positionDiffs[0].action,'CREATE');
  s.applyBrokerSync(bStmt,{brokerAccountId:b.id});s.applyBrokerSync(bStmt,{brokerAccountId:b.id});
  assert.equal(s.getState().investments.length,2);assert.equal(s.getState().wealthSnapshots.length,2);
  const close=s.parseBrokerSyncPayload({broker:'DEMO',accountRef:'B',statementDate:'2024-02-29',closedPositions:[{ticker:'DEMO',currency:'USD',realizedPnl:5}]});
  s.applyBrokerSync(close,{brokerAccountId:b.id});s.applyBrokerSync(close,{brokerAccountId:b.id});
  assert.equal(s.getState().investments.find(i=>i.linkedAccountId===a.id).shares,10);
  assert.equal(s.getState().transactions.length,0);await s.flush();
});

test('FPDA offsets on a medical-only premium reverse exactly',async()=>{
  const {store:s}=await app();init(s);
  const source=s.addInvestment({name:'Demo A',type:'INSURANCE',currency:'MOP',fpdaBalance:100,cumulativeDividends:120});
  const target=s.addInvestment({name:'Demo B',type:'INSURANCE',currency:'MOP'});
  const bank=account(s,'Bank','MOP',100);
  s.payPolicyPremium({policyId:target.id,savingsAmount:0,medicalAmount:50,accountKind:'ACCOUNT',fromAccountId:bank.id,
    fromBalanceId:bank.balances[0].id,fpdaSourcePolicyId:source.id,fpdaRedeemAmount:40});
  s.deleteTransaction(s.getState().transactions[0].id);
  const restored=s.getState().investments.find(i=>i.id===source.id);
  assert.equal(restored.fpdaBalance,100);assert.equal(restored.cumulativeDividends,120);
  assert.equal(restored.cumulativeRedeemed,0);assert.equal(balance(s,bank),100);await s.flush();
});

test('restore validates before writing and keeps an atomic recovery point',async()=>{
  const {store:s}=await app();init(s);const a=account(s,'Bank','USD',50);const old=s.exportJSON();
  expense(s,a,5,'sample');await s.flush();
  await assert.rejects(s.importJSON('{"positions":[]}'));assert.equal(balance(s,a),45);
  await s.importJSON(old);assert.equal(balance(s,a),50);assert.equal((await s.readRecovery()).transactions.length,1);
});

test('stale browser tab cannot overwrite a committed ledger or its mirror',async()=>{
  const shared={indexedDB:new IDBFactory(),localStorage:memory()};
  const {store:a}=await app(shared);init(a);await a.flush();
  const {store:b}=await app(shared);
  a.addTransaction({title:'A',amount:1});b.addTransaction({title:'B',amount:2});
  const result=await Promise.allSettled([a.flush(),b.flush()]);
  assert.equal(result.filter(r=>r.status==='rejected').length,1);
  const loser=result[0].status==='rejected'?a:b;assert.equal(loser.getStorageStats().phase,'error');
  const {store:fresh}=await app(shared);assert.equal(fresh.getState().transactions.length,1);
  assert.notEqual(fresh.getState().transactions[0].title,loser.getState().transactions[0].title);
});

function github() {
  let current=null, seq=0;
  const history=new Map();
  const clone=v=>JSON.parse(JSON.stringify(v));
  async function fetch(url, opts) {
    const path=new URL(url).pathname, body=opts.body?JSON.parse(opts.body):null;
    const reply=v=>({ok:true,status:200,json:async()=>clone(v)});
    if(path==='/user')return reply({login:'demo'});
    if(path==='/gists' && !body)return reply(current?[current]:[]);
    if(path==='/gists' || (path==='/gists/mock' && opts.method==='PATCH')){
      if (!current)current={id:'mock',public:body.public,owner:{login:'demo'},files:{}};
      for(const [k,v] of Object.entries(body.files)){if(v===null)delete current.files[k];else current.files[k]=v;}
      const version='revision-'+(++seq);current.history=[{version}];history.set(version,clone(current));return reply(current);
    }
    if(path==='/gists/mock')return reply(current);
    if(path.startsWith('/gists/mock/'))return reply(history.get(path.split('/').pop()));
    throw new Error('unexpected mocked route');
  }
  return {fetch,head:()=>current};
}

test('remembering this device unlocks after restart and runs the existing daily backup', async () => {
  const gh = github();
  const shared = {indexedDB:new IDBFactory(), localStorage:memory(), fetch:gh.fetch};
  const first = await app(shared);
  init(first.store);
  const login = {token:'fixture-device-token', passphrase:'fixture-device-password'};
  await first.cloud.testAndConnect(login);
  const locked = await app(shared);
  await locked.cloud.ready;
  assert.equal(locked.cloud.getStatus().locked, true);
  assert.equal(locked.cloud.getStatus().configured, false);
  await locked.cloud.testAndConnect({...login, gistId:'mock', rememberDevice:true});
  const envelope = shared.localStorage.getItem('wealth_cloud_device_v1:/');
  assert.ok(JSON.parse(envelope).ct);
  const storedKey = await locked.store.getDeviceCredentialKey();
  assert.equal(storedKey.extractable, false);
  for (const value of Object.values(login)) {
    for (const output of [envelope, shared.localStorage.getItem('wealth_cloud_cfg_v1'),
      locked.store.exportJSON(), JSON.stringify(gh.head())]) assert.equal(output.includes(value), false);
  }
  const prefs = JSON.parse(shared.localStorage.getItem('wealth_cloud_cfg_v1'));
  shared.localStorage.setItem('wealth_cloud_cfg_v1', JSON.stringify({...prefs,lastSyncDate:'2000-01-01'}));
  const reopened = await app(shared);
  await reopened.cloud.maybeAutoDailySync();
  assert.equal(reopened.cloud.getStatus().remembered, true);
  assert.equal(reopened.cloud.getStatus().syncedToday, true);
  assert.equal(gh.head().history[0].version, 'revision-2');
  reopened.cloud.forgetDevice();
  assert.equal(reopened.cloud.getStatus().configured, true);
  assert.equal(shared.localStorage.getItem('wealth_cloud_device_v1:/'), null);
  const forgotten = await app(shared);
  await forgotten.cloud.ready;
  assert.equal(forgotten.cloud.getStatus().locked, true);
  assert.equal(forgotten.cloud.getStatus().gistId, 'mock');
  await forgotten.cloud.testAndConnect({...login, gistId:'mock', rememberDevice:true});
  forgotten.cloud.disconnect();
  const disconnected = await app(shared);
  await disconnected.cloud.ready;
  assert.equal(disconnected.cloud.getStatus().configured, false);
  assert.equal(disconnected.cloud.getStatus().gistId, '');
  assert.equal(shared.localStorage.getItem('wealth_cloud_device_v1:/'), null);
});

test('unreadable device credentials stay locked and a failed unlock does not save a password', async () => {
  const gh = github();
  const shared = {indexedDB:new IDBFactory(), localStorage:memory(),fetch:gh.fetch};
  const first = await app(shared);
  init(first.store);
  await first.cloud.testAndConnect({token:'fixture-token',passphrase:'fixture-pass',rememberDevice:true});
  shared.localStorage.setItem('wealth_cloud_device_v1:/', '{"iv":"bad","ct":"bad"}');
  const fresh = await app(shared);
  await fresh.cloud.maybeAutoDailySync();
  assert.equal(fresh.cloud.getStatus().locked, true);
  assert.equal(fresh.cloud.getStatus().remembered, false);
  const result = await fresh.cloud.testAndConnect({token:'fixture-token',gistId:'mock',passphrase:'wrong',rememberDevice:true});
  assert.equal(result.mode, 'NEEDS_RECOVERY');
  assert.equal(shared.localStorage.getItem('wealth_cloud_device_v1:/'), null);
  assert.equal(gh.head().history[0].version, 'revision-1');
});
test('encrypted backups rekey all years, detect divergence, reject missing shards and public destinations',async()=>{
  const gh=github(), A=await app({fetch:gh.fetch}), B=await app({fetch:gh.fetch});init(A.store);
  for(const year of ['2024','2025']) A.store.addTransaction({date:year+'-01-01',title:'demo',amount:1});
  const connect=(client,passphrase,gistId='')=>client.cloud.testAndConnect({token:'fixture-token',passphrase,gistId});
  await assert.rejects(connect(A,''));await connect(A,'first');
  assert.ok(!A.localStorage.getItem('wealth_cloud_cfg_v1').includes('fixture-token'));
  assert.ok(!A.localStorage.getItem('wealth_cloud_cfg_v1').includes('first'));
  await connect(A,'second','mock');await A.cloud.pushToCloud();
  await assert.rejects(B.cloud.pullFromCloud({token:'fixture',gistId:'mock',passphrase:'first'}));
  await B.cloud.pullFromCloud({token:'fixture',gistId:'mock',passphrase:'second'});
  assert.equal(B.store.getState().transactions.length,2);
  A.store.addTransaction({title:'A only',amount:3});await A.cloud.pushToCloud();
  B.store.addTransaction({title:'B only',amount:4});assert.ok((await B.cloud.pushToCloud()).conflict);
  const files=gh.head().files;
  const yearFile=Object.keys(files).find(k=>k.endsWith('tx_2024.json'));
  delete files[yearFile];const local=B.store.exportJSON();await assert.rejects(B.cloud.pullFromCloud());
  assert.equal(B.store.exportJSON(),local);
  gh.head().public=true;await assert.rejects(connect(A,'second','mock'));await assert.rejects(A.cloud.pushToCloud());
});

test('reports translate historical bases and aggregate individual policies without replaying duplicate statements', async () => {
  const {store:s}=await app(); init(s);
  const policy=(id,value)=>({policyNo:id,name:id,accountValue:value,principal:value,currency:'MOP',policyKind:'SAVINGS'});
  const sync=(date,policies)=>s.applyPolicySync(s.parseStatementSyncPayload({schema:'wealth-policy-sync-v1',statementDate:date,policies}));
  sync('2024-01-01',[policy('DEMO-A',100),policy('DEMO-B',250)]);sync('2024-02-01',[policy('DEMO-A',120)]);
  const statement=s.parseBrokerSyncPayload({broker:'Fixture',accountRef:'Demo',statementDate:'2024-01-03',
    positions:[{ticker:'DEMO',currency:'MOP',shares:1,marketValue:803,costBasis:803}],
    periodSummary:{netDividends:[{currency:'MOP',net:12}]}});
  s.applyBrokerSync(statement,{});s.applyBrokerSync(statement,{});
  function report(){return s.getStatementPerformance(s.getState(),{bounded:false},'ALL')}
  assert.equal(report().endingValueBase,1173);assert.equal(report().sumPeriodDivBase,12);
  s.setBaseCurrency('USD');assert.ok(Math.abs(report().endingValueBase-1173/8.03)<0.02);
  assert.equal(report().sumPeriodDivBase,1.49);await s.flush();
});

function brokerPeriod(s,ref,start,end,n,broker='Interactive Brokers',date=end) {
  const parsed=s.parseStatementSyncPayload({broker,accountRef:ref,periodStart:start,periodEnd:end,statementDate:date,
    positions:[{ticker:'DEMO',currency:'MOP',marketValue:100+n,costBasis:100}],
    periodSummary:{netDividends:[{currency:'MOP',net:n}],realizedPnl:[{currency:'MOP',amount:30}],
      commissions:[{currency:'MOP',amount:-n},{currency:'USD',amount:-1}],
      brokerInterest:[{currency:'MOP',amount:2}]}
  });
  return s.applyBrokerSync(parsed,{}).snap;
}

test('broker YTD uses covering period once per account while keeping both valuations',async()=>{
  const {store:s}=await app();init(s);
  const year={bounded:true,start:'2026-01-01',end:'2026-12-31'};
  const report=(group='ALL')=>s.getStatementPerformance(s.getState(),year,group);
  const first=brokerPeriod(s,'A',year.start,'2026-11-30',11);
  const latest=brokerPeriod(s,'A',year.start,'2026-12-24',12);
  const r=report();
  assert.deepEqual([r.sumPeriodDivBase,r.sumPeriodRealizedBase,r.sumPeriodCommBase,r.sumPeriodInterestBase],[12,30,-20.03,2]);
  assert.deepEqual([r.count,r.chartSeries.length,r.endingValueBase,r.valDelta],[2,2,112,1]);
  assert.equal(r.periodNotes[first.id],'covered');
  assert.equal(r.periodNotes[latest.id],undefined);
  assert.equal(r.periodCoverage,'2026-01-01 至 2026-12-24');
  brokerPeriod(s,'B',year.start,'2026-12-24',7);
  assert.equal(report().sumPeriodDivBase,19);
  assert.equal(report(r.groups[0].key).sumPeriodDivBase,12);
  brokerPeriod(s,'A',year.start,'2026-12-24',14,'IBKR','2026-12-25');
  assert.equal(report().sumPeriodDivBase,21);
  assert.equal(report().includedAccountsCount,2);
  await s.flush();
});

test('broker periods combine disjoint months and flag partial overlap, unknown and outside ranges',async()=>{
  const {store:s}=await app();init(s);
  const report=(window={bounded:false})=>s.getStatementPerformance(s.getState(),window,'ALL');
  brokerPeriod(s,'D','2026-02-01','2026-02-28',7);
  brokerPeriod(s,'D','2026-01-01','2026-01-31',3);
  assert.equal(report().sumPeriodDivBase,10);
  const partial=brokerPeriod(s,'D','2026-01-30','2026-02-03',17);
  assert.equal(report().sumPeriodDivBase,10);
  assert.equal(report().periodNotes[partial.id],'partial');
  const all=brokerPeriod(s,'D','2026-01-01','2026-02-28',13);
  assert.equal(report().sumPeriodDivBase,13);
  const feb=report({bounded:true,start:'2026-02-01',end:'2026-02-28'});
  assert.equal(feb.sumPeriodDivBase,7);
  assert.equal(feb.periodNotes[all.id],'outside');
  const missing=brokerPeriod(s,'D',null,'2026-03-01',99);
  assert.equal(report().sumPeriodDivBase,13);
  assert.equal(report().periodNotes[missing.id],'unknown');
  assert.equal(report().count,5);
  await s.flush();
});

test('broker Treasury maturity survives prompt, preview, reimport and legacy upgrade',async()=>{
  const clock={date:'2027-01-01'};
  const {store:s}=await app({clock});init(s);
  const parsed=(extras={})=>s.parseStatementSyncPayload({broker:'Fixture',accountRef:'Test',periodStart:'2026-01-01',
    statementDate:'2026-12-22',positions:[{ticker:'DEMO-BILL',type:'TBILL',name:'United States Treasury B 04/08/27',
      currency:'USD',costBasis:95,marketValue:98,...extras}]});
  const old=parsed();
  assert.equal(old.positions[0].maturityDate,'2027-04-08');
  assert.equal(s.previewBrokerSync(old).positionDiffs[0].maturityDate,'2027-04-08');
  const {snap}=s.applyBrokerSync(old,{});
  assert.equal(snap.items[0].maturityDate,'2027-04-08');
  const raw=JSON.parse(s.exportJSON());
  assert.equal(raw.investments[0].startDate,null);
  delete raw.investments[0].maturityDate;
  delete raw.wealthSnapshots[0].items[0].maturityDate;
  await s.importJSON(JSON.stringify(raw));
  const current=()=>s.getState().investments[0];
  assert.equal(current().maturityDate,'2027-04-08');
  assert.equal(s.getInvestmentMetrics(current()).remainingDays,97);
  assert.equal(s.getState().wealthSnapshots[0].items[0].maturityDate,'2027-04-08');
  const explicit=parsed({maturityDate:'2027-05-10',faceValue:100,startDate:'2026-12-18'});
  s.applyBrokerSync(explicit,{});s.applyBrokerSync(old,{});
  assert.equal(current().maturityDate,'2027-05-10');
  assert.equal(current().faceValue,100);
  assert.equal(current().startDate,'2026-12-18');
  assert.equal(s.getState().investments.length,1);
  assert.equal(parsed({name:'Treasury B 02/30/27'}).positions[0].maturityDate,null);
  assert.equal(parsed({name:'Unclear 04/08/27'}).positions[0].maturityDate,null);
  assert.equal(parsed({name:'T-Bill',maturityDate:'2028-02-29'}).positions[0].maturityDate,'2028-02-29');
  assert.equal(parsed({name:'Stock 04/08/27',type:'STOCK_ETF'}).positions[0].maturityDate,null);
  const prompt=fs.readFileSync('js/mod4_wealth.js','utf8').split('【情況 B')[0];
  assert.match(prompt,/"maturityDate"/);
  assert.match(prompt,/"faceValue"/);
  await s.flush();
});

test('legacy backups retain account identity and payment behavior without embedding personal policy numbers', async()=>{
  const {store:s}=await app();init(s);
  const policy=s.addInvestment({type:'INSURANCE',name:'Demo',policyKind:'ILAS',policyNo:'DEMO-POLICY-X',currency:'MOP'});
  s.payPolicyPremium({policyId:policy.id,savingsAmount:50,addValueEqualSavings:false});
  const backup=JSON.parse(s.exportJSON());
  delete backup.investments[0].premiumAddsValue;delete backup.meta.fxPrecision;
  for(const cur of Object.keys(backup.meta.fxRates)) backup.meta.fxRates[cur]=Number(backup.meta.fxRates[cur].toFixed(2))||1;
  const restore=await s.importJSON(JSON.stringify(backup));
  assert.equal(restore.investments[0].policyNo,'DEMO-POLICY-X');assert.equal(restore.investments[0].premiumAddsValue,false);
  assert.equal(restore.meta.fxRates.JPY,0.053);
  s.updateInvestment(policy.id,{premiumAddsValue:true});assert.equal(s.getState().investments[0].premiumAddsValue,true);
  await s.flush();
});

test('a failed fallback save stays visible, retains edits and can be retried',async()=>{
  const local=memory();
  const locks={request:async(key,fn)=>fn()};const scope={window:null,navigator:{locks},localStorage:local};scope.window=scope;
  vm.createContext(scope);vm.runInContext(fs.readFileSync('js/store.js','utf8'),scope);
  const s=scope.WealthStore;await s.ready;init(s);await s.flush();
  const set=local.setItem;local.setItem=()=>{throw new Error('QuotaExceededError')};
  s.addTransaction({title:'pending',amount:7});await assert.rejects(s.flush());assert.equal(s.getStorageStats().phase,'error');
  assert.equal(JSON.parse(s.exportJSON()).transactions[0].title,'pending');assert.equal(s.runDiagnostics().at(-1).ok,false);
  local.setItem=set;await s.retrySave();assert.equal(s.getStorageStats().phase,'saved');
  assert.equal(JSON.parse(local.getItem('wealth_pwa_state_v19')).transactions[0].title,'pending');
});

test('legacy cleartext Gist can be restored and migrated to encrypted yearly files',async()=>{
  const gh=github(), a=await app({fetch:gh.fetch});init(a.store);a.store.addTransaction({date:'2024-01-03',amount:2});
  const st=JSON.parse(a.store.exportJSON()), txs=st.transactions;delete st.transactions;
  const json=JSON.stringify(txs);let hash=2166136261;
  for(let i=0;i<json.length;i++)hash=Math.imul(hash^json.charCodeAt(i),16777619);
  const manifest={schema:'wealth-gist-v1',years:['2024'],txCount:1,encrypted:false,
    yearHashes:{2024:(hash>>>0).toString(36)+'_'+json.length},updatedAt:st.meta.updatedAt};
  await gh.fetch('https://api.github.com/gists',{method:'POST',body:JSON.stringify({public:false,files:{
    'wealth_manifest.json':{content:JSON.stringify(manifest)},'wealth_core.json':{content:JSON.stringify(st)},'tx_2024.json':{content:json}
  }})});
  await a.cloud.pullFromCloud({token:'fixture',gistId:'mock',passphrase:''});
  assert.equal(a.store.getState().transactions.length,1);
  await a.cloud.testAndConnect({token:'fixture',gistId:'mock',passphrase:'next'});
  assert.ok((await a.cloud.pushToCloud()).ok);assert.ok(!gh.head().files['wealth_core.json']);assert.ok(!gh.head().files['tx_2024.json']);
  const b=await app({fetch:gh.fetch});await b.cloud.pullFromCloud({token:'fixture',gistId:'mock',passphrase:'next'});
  assert.equal(b.store.getState().transactions.length,1);
});

test('two concurrent devices retain both encrypted branches and require explicit conflict resolution',async()=>{
  const gh=github();let releases=[], waitForBoth=false;
  const fetch=async(url,opts)=>{
    if(waitForBoth && opts.method==='PATCH'){
      await new Promise(resolve=>{releases.push(resolve);if(releases.length===2){waitForBoth=false;releases.forEach(fn=>fn())}});
    }
    return gh.fetch(url,opts);
  };
  const a=await app({fetch}),b=await app({fetch});init(a.store);
  await a.cloud.testAndConnect({token:'test',passphrase:'fixture'});
  await b.cloud.pullFromCloud({token:'test',passphrase:'fixture',gistId:'mock'});
  a.store.addTransaction({amount:1,title:'branch A'});b.store.addTransaction({amount:2,title:'branch B'});
  waitForBoth=true;const results=await Promise.all([a.cloud.pushToCloud(),b.cloud.pushToCloud()]);
  assert.ok(results.some(r=>r.conflict));
  const heads=Object.keys(gh.head().files).filter(k=>k.startsWith('head_'));assert.equal(heads.length,2);
  for(const key of heads){const head=JSON.parse(gh.head().files[key].content);
    assert.ok(gh.head().files['device_'+head.writer+'_tx_'+head.years[0]+'.json']);}
  const conflict=await b.cloud.pushToCloud();assert.ok(conflict.conflict);
  assert.ok((await b.cloud.pushToCloud({force:true,expectedVersion:conflict.remoteManifest.expectedVersion})).ok);
  await a.cloud.pullFromCloud();assert.equal(a.store.getState().transactions[0].title,'branch B');
  assert.equal((await a.store.readRecovery()).transactions[0].title,'branch A');
});
