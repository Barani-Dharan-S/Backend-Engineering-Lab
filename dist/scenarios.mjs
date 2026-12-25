import {extended} from './extended.mjs';
const p=(key,label,values,initial)=>({key,label,values,initial});
const m=(label,value)=>[label,String(value)];
const frame=(title,detail,active,metrics,state='neutral',nodeStates=[])=>({title,detail,active,metrics,state,nodeStates});
const nodes=(a,b,c)=>[{name:a,symbol:'◈'},{name:b,symbol:'{ }'},{name:c,symbol:'▤'}];
const result=(frames,summary)=>({frames,summary});
const quiz=(question,options,correct,why)=>({question,options,correct,why});
const money=n=>'₹'+n.toLocaleString('en-IN');
const stockMetrics=(stock,accepted,version)=>[m('Stock in database',stock),m('Accepted units',accepted),m('Version',version??'—'),m('Expected remaining',stock===null?'—':'Check final')];
export const scenarios=[
{
 id:'race',group:'Concurrency & DB',icon:'≋',title:'Race condition',difficulty:'Foundation',tags:['Race condition','Pessimistic lock'],description:'Two servers reserve the same inventory at nearly the same time. Watch how a shared database can lose an update.',
 nodes:nodes('Clients A + B','Server A / B','Product database'),params:[p('stock','Initial stock',[5,10,20],10)],
 failure:'Both servers read the same old stock and overwrite each other. A JVM-local synchronized block cannot coordinate across instances.',
 protection:'Lock the shared product row before reading stock. Server B waits, re-reads the committed value, and either reserves or rejects.',
 simulate(mode,{stock:s}){const a=3,b=4;const accepted=s>=a+b;const end=accepted?s-a-b:s-a;const f=[frame('Two requests arrive','A requests 3 units; B requests 4. Both target product 101.',[0],stockMetrics(s,0), 'neutral',['3 + 4 units','Ready','Stock '+s])];if(mode==='unsafe'){f.push(frame('Both read the same stock',`A reads ${s} and B reads ${s}. Neither has a row lock.`,[1,2],stockMetrics(s,0),'warn',['Waiting','A='+s+' · B='+s,'Stock '+s]),frame('A writes its result',`A writes ${s-a} and accepts its 3 units.`,[1,2],stockMetrics(s-a,a),'neutral',['A accepted','A saves','Stock '+(s-a)]),frame('B overwrites A',`B uses its stale value ${s}, writes ${s-b}, and accepts 4 units. Both accepted, but the stored stock is wrong.`,[1,2],[m('Stock in database',s-b),m('Accepted units',a+b),m('Expected remaining',s-a-b),m('Integrity','Broken')],'bad',['Both accepted','Stale write','Stock '+(s-b)]));return result(f,'Lost update: stored '+(s-b)+' instead of '+(s-a-b)+'. Both requests were accepted.');}
 f.push(frame('A takes the row lock','SELECT FOR UPDATE locks product 101 in A’s transaction. B must wait.',[1,2],stockMetrics(s,0),'neutral',['Waiting','A holds lock','B waits']),frame('A commits and releases the lock',`A reserves 3 units. Committed stock is ${s-a}.`,[1,2],stockMetrics(s-a,a),'neutral',['A accepted','A committed','Stock '+(s-a)]),frame('B re-reads under lock',`B sees ${s-a}, not the old value ${s}. It ${accepted?'reserves 4 units':'rejects due to insufficient stock'}.`,[1,2],[m('Stock in database',end),m('Accepted units',accepted?7:3),m('Rejected requests',accepted?0:1),m('Integrity','Preserved')],'good',['A/B resolved','B re-checks','Stock '+end]));return result(f,'Correct remaining stock: '+end+'. The database enforces consistency across servers.');},
 code:[{title:'Repository · pessimistic write lock',language:'Java',text:`public interface ProductRepository extends JpaRepository<Product, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Product p where p.id = :id")
    Optional<Product> findForUpdate(@Param("id") Long id);
}`},{title:'Service · lock then check',language:'Java',text:`@Service
@RequiredArgsConstructor
class InventoryService {
    private final ProductRepository repository;

    @Transactional
    public void reserve(Long id, int quantity) {
        if (quantity <= 0) throw new IllegalArgumentException();
        Product p = repository.findForUpdate(id).orElseThrow();
        if (p.getStock() < quantity) {
            throw new InsufficientStockException();
        }
        p.setStock(p.getStock() - quantity);
        // JPA dirty checking saves within this transaction.
    }
}`},{title:'Equivalent atomic SQL alternative',language:'SQL',text:`UPDATE product SET stock = stock - :quantity
WHERE id = :id AND stock >= :quantity;
-- Rows affected = 1: reserved; 0: insufficient or missing.`}],
 interview:'A race condition occurs when concurrent operations depend on shared state and their execution order affects the outcome. For stock, I enforce the invariant in the database using a guarded update or pessimistic row lock. All contenders must follow the same rule, and I keep the transaction short.',
 pitfall:'Locking only the Java method is insufficient in a horizontally scaled deployment. Never hold a DB row lock while calling a slow external API.',
 quiz:quiz('A and B are running on different JVMs. Which protection actually coordinates them?',['synchronized on the service method','Shared database row lock','volatile on the Java stock field'],1,'The database is shared by both JVMs. A local Java monitor or volatile field covers only that JVM.')
},
{
 id:'version',group:'Concurrency & DB',icon:'v',title:'Optimistic locking · @Version',difficulty:'Intermediate',tags:['JPA','Optimistic locking'],description:'Two users read the same record version. Compare a blind write with version-aware retries.',
 nodes:nodes('Requests A + B','JPA / Hibernate','Versioned product'),params:[p('stock','Initial stock',[5,10,20],10)],
 failure:'A stale entity can overwrite a newer update when no version is checked.',protection:'Hibernate includes the old version in UPDATE. A stale update affects zero rows, so retry the entire operation in a fresh transaction.',
 simulate(mode,{stock:s}){let f=[frame('Read record version',`Both requests read stock ${s}, version 1. A needs 3 units, B needs 4.`,[0,1,2],[m('Stock',s),m('Version',mode==='safe'?1:'No version'),m('Conflicts',0),m('Accepted',0)])];f.push(frame('A updates first',`A reserves 3. ${mode==='safe'?'Version increments to 2.':'No version check.'}`,[1,2],[m('Stock',s-3),m('Version',mode==='safe'?2:'No version'),m('Conflicts',0),m('Accepted',1)]));if(mode==='unsafe'){f.push(frame('B writes from stale entity',`B calculates ${s}-4 and overwrites the stock, losing A’s change.`,[1,2],[m('Stock',s-4),m('Expected',s-7),m('Conflicts',0),m('Accepted',2)],'bad'));return result(f,'A stale write silently succeeded.');}f.push(frame('B’s version check fails','UPDATE ... WHERE id=101 AND version=1 matches zero rows. Hibernate throws OptimisticLockException (usually translated by Spring).',[1,2],[m('Stock',s-3),m('Version',2),m('Conflicts',1),m('Accepted',1)],'warn'),frame('Retry in a fresh transaction',`B reads version 2 and stock ${s-3}. ${s>=7?'Enough stock: save and increment version.':'Not enough stock: reject without a write.'}`,[0,1,2],[m('Stock',s>=7?s-7:s-3),m('Version',s>=7?3:2),m('Conflicts',1),m('Accepted',s>=7?2:1)],'good'));return result(f,'Stale data cannot overwrite a newer committed row.');},
 code:[{title:'Entity · version column',language:'Java',text:`@Entity
class Product {
    @Id private Long id;
    private int stock;

    @Version
    private Long version;

    // getters and setters
}`},{title:'One attempt · transaction boundary',language:'Java',text:`@Service
@RequiredArgsConstructor
class ReservationAttempt {
    private final ProductRepository repository;

    @Transactional
    public void reserve(Long id, int qty) {
        Product p = repository.findById(id).orElseThrow();
        if (qty <= 0 || p.getStock() < qty)
            throw new InsufficientStockException();
        p.setStock(p.getStock() - qty);
        repository.flush(); // surface version conflict
    }
}`},{title:'Retry outside the failed transaction',language:'Java',text:`@Service
@RequiredArgsConstructor
class ReservationService {
    private final ReservationAttempt attempt;

    public void reserve(Long id, int qty) {
        for (int i = 0; i < 3; i++) {
            try {
                attempt.reserve(id, qty); // fresh transaction
                return;
            } catch (ObjectOptimisticLockingFailureException e) {
                if (i == 2) throw e;
            }
        }
    }
}`}],
 interview:'@Version is a Jakarta Persistence annotation. Hibernate verifies the original version when updating a row. Another writer changes the version, so a stale writer gets a conflict instead of silently overwriting it. Retry the whole business operation, re-read state, and keep retries bounded.',
 pitfall:'@Version does not automatically retry or fix stale calculations. A version on the parent will not protect child-only inserts unless the parent version is also changed.',
 quiz:quiz('B read version 1, but A has committed version 2. What happens when B updates?', ['Hibernate automatically recalculates B’s business logic','UPDATE with version=1 matches no row and raises a conflict','B always waits until version becomes 1 again'],1,'The stale version guard fails. The application must decide whether to retry in a new transaction.')
},
{
 id:'idempotency',group:'Concurrency & DB',icon:'≡',title:'Idempotency key collision',difficulty:'Advanced',tags:['Payments','Unique constraint'],description:'Multiple copies of one payment request reach different servers at the same time. See exactly who claims the key.',
 nodes:nodes('Client retries','API instances','Shared database'),params:[p('copies','Request copies',[2,3,5],2),p('amount','Payment amount',[500,1000,2500],500)],
 failure:'Read-then-insert is not atomic without a unique constraint. Every server may create a payment.',protection:'A database unique index arbitrates INSERT. The first committed claim wins; later copies reuse its result.',
 simulate(mode,{copies:n,amount:a}){let f=[frame('All copies arrive',`${n} requests carry idempotency key TX-101 and amount ${money(a)}.`,[0],[m('Requests',n),m('Payments',0),m('Debited',money(0)),m('Key','Unclaimed')])];if(mode==='unsafe'){f.push(frame('Every server checks first','All SELECTs return no existing key. None has claimed anything atomically.',[1,2],f[0].metrics,'warn'));for(let i=1;i<=n;i++)f.push(frame('Copy '+i+' creates payment',`The server trusts its earlier read and creates another payment.`,[1,2],[m('Requests',n),m('Payments',i),m('Debited',money(i*a)),m('Key','Unchecked')],i===1?'neutral':'bad'));return result(f,`${n} payments instead of one. Total debited ${money(a*n)}; duplicate loss ${money(a*(n-1))}.`);}
 f.push(frame('All copies attempt INSERT','The database unique index serializes conflicting inserts. One request establishes the entry; the others wait for that transaction.',[1,2],[m('Requests',n),m('Payments',0),m('Debited',money(0)),m('Key','Claim in progress')],'warn'),frame('Winning transaction commits','One INSERT succeeds and the payment plus stored result commits in the same local transaction.',[1,2],[m('Requests',n),m('Payments',1),m('Debited',money(a)),m('Key','Completed')],'good'));f.push(frame('Other copies reuse the result',`${n-1} conflicting INSERTs affect zero rows. The API loads the committed response and returns payment #101.`,[0,1,2],[m('Requests',n),m('Payments',1),m('Debited',money(a)),m('Reused',n-1)],'good'));return result(f,'One payment created; every duplicate gets the same outcome.');},
 code:[{title:'Database · unique key claim',language:'SQL',text:`CREATE TABLE payment_request (
    idem_key text PRIMARY KEY,
    request_hash text NOT NULL,
    payment_id bigint
);
INSERT INTO payment_request(idem_key, request_hash)
VALUES (:key, :hash)
ON CONFLICT DO NOTHING;
-- Affected rows: 1 = claimed, 0 = already claimed.`},{title:'Spring Data · atomic claim',language:'Java',text:`interface RequestRepository extends JpaRepository<PaymentRequest, String> {
    @Modifying
    @Query(value = """
        INSERT INTO payment_request(idem_key,request_hash)
        VALUES (:key,:hash) ON CONFLICT DO NOTHING
        """, nativeQuery = true)
    int claim(@Param("key") String key, @Param("hash") String hash);
}`},{title:'Service · reuse original outcome',language:'Java',text:`@Transactional
public PaymentResult pay(String key, PaymentCommand cmd) {
    String hash = canonicalRequestHash(cmd);
    if (requests.claim(key, hash) == 0) {
        PaymentRequest old = requests.findById(key).orElseThrow();
        if (!old.getRequestHash().equals(hash)) throw new KeyReuseException();
        return payments.loadResult(old.getPaymentId());
    }
    Payment payment = payments.createLocalPayment(cmd);
    PaymentRequest claim = requests.findById(key).orElseThrow();
    claim.setPaymentId(payment.getId());
    return PaymentResult.from(payment);
}`}],
 interview:'I use a caller-provided idempotency key and a database uniqueness constraint to claim it atomically. The winning INSERT creates the local payment and result in the same transaction. Duplicate requests return the stored result; a key reused for different input is rejected.',
 pitfall:'A local DB transaction cannot undo a remote bank charge. For remote providers use a stable provider idempotency key or reconcile the original reference, typically with durable async processing.',
 quiz:quiz('Both servers INSERT the same key simultaneously. Who wins?',['The first HTTP request is guaranteed to win','The DB unique index arbitrates; the losing insert waits and conflicts after commit','Both inserts succeed if they are separate JVMs'],1,'The shared unique index, not Spring or request arrival order, determines the claim.')
},
{
 id:'deadlock',group:'Concurrency & DB',icon:'⇄',title:'Database deadlock',difficulty:'Advanced',tags:['Row locks','Lock ordering'],description:'Two opposite-direction transfers lock accounts in conflicting order. See the cycle and remove it.',
 nodes:nodes('Transfers A / B','Transaction locks','Accounts 101 / 202'),params:[p('balance','Starting balance/account',[1000,2000,5000],1000)],
 failure:'A holds lock 101 and waits for 202, while B holds lock 202 and waits for 101. The database aborts a victim.',protection:'Every transfer acquires rows in ascending account-ID order, independent of transfer direction.',
 simulate(mode,{balance:b}){let f=[frame('Transfers arrive','A sends ₹100 from 101 to 202; B sends ₹200 from 202 to 101.',[0],[m('Account 101',money(b)),m('Account 202',money(b)),m('Committed',0),m('Waiting',0)]),frame('A locks account 101','The first transaction holds row 101.',[1,2],[m('Held by A','101'),m('Held by B','—'),m('Committed',0),m('Waiting',0)])];if(mode==='unsafe'){f.push(frame('B locks account 202','Both transactions hold one row each.',[1,2],[m('Held by A','101'),m('Held by B','202'),m('Committed',0),m('Waiting',0)]),frame('Circular wait','A needs 202; B needs 101. Neither can continue.',[1,2],[m('A waits for','202'),m('B waits for','101'),m('Committed',0),m('Waiting',2)],'bad'),frame('Database aborts a victim','Example: B is rolled back, A can proceed. The victim must retry in a new transaction.',[1,2],[m('Account 101',money(b-100)),m('Account 202',money(b+100)),m('Committed',1),m('Rolled back',1)],'bad'));return result(f,'Deadlock detected; one operation needs a safe retry.');}f.push(frame('B also requests 101 first','B waits without holding 202. There cannot be a circular dependency here.',[1,2],[m('Held by A','101'),m('Held by B','—'),m('Committed',0),m('Waiting',1)],'warn'),frame('A locks 202 and commits','A transfers ₹100; locks release together.',[1,2],[m('Account 101',money(b-100)),m('Account 202',money(b+100)),m('Committed',1),m('Waiting',1)]),frame('B locks 101 then 202 and commits','B re-reads balances and transfers ₹200 in the opposite direction.',[1,2],[m('Account 101',money(b+100)),m('Account 202',money(b-100)),m('Committed',2),m('Waiting',0)],'good'));return result(f,'Both transfers commit. Total balance remains '+money(b*2)+'.');},
 code:[{title:'Repository · lock one account',language:'Java',text:`@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select a from Account a where a.id = :id")
Optional<Account> lockById(@Param("id") Long id);`},{title:'Service · consistent order',language:'Java',text:`@Transactional
public void transfer(long from, long to, long paise) {
    if (from == to || paise <= 0) throw new IllegalArgumentException();
    Account first = repository.lockById(Math.min(from,to)).orElseThrow();
    Account second = repository.lockById(Math.max(from,to)).orElseThrow();
    Account sender = first.getId() == from ? first : second;
    Account receiver = first.getId() == from ? second : first;
    sender.debit(paise); // validates sufficient funds
    receiver.credit(paise);
}`}],
 interview:'A deadlock is a circular wait: each transaction owns a resource needed by another. Databases detect it and abort one transaction. To reduce deadlocks, lock resources in the same order, keep transactions short, and retry deadlock victims from a fresh transaction.',
 pitfall:'Lock ordering prevents this specific cycle, not every possible deadlock across a complex database. Keep bounded retries and monitoring.',
 quiz:quiz('Which change removes the circular wait in this example?',['Lock sender first','Lock smaller account ID first for every transfer','Increase the connection pool'],1,'Every transaction starts with the same row, so the second one waits without holding the row the first needs.')
},
{
 id:'transaction',group:'Concurrency & DB',icon:'⊞',title:'@Transactional & rollback',difficulty:'Foundation',tags:['Spring','ACID'],description:'A transfer debits one account and fails before crediting the other. Observe the invariant with and without a transaction.',
 nodes:nodes('Transfer request','Transfer service','Accounts DB'),params:[p('amount','Transfer amount',[100,250,500],250)],
 failure:'Independent DB writes can leave the debit committed even though the credit failed.',protection:'Group debit and credit in a single Spring-managed local transaction; roll back both on failure.',
 simulate(mode,{amount:a}){const b=1000;let f=[frame('Transfer requested',`Send ${money(a)} from account A to B. Each starts with ₹1,000.`,[0],[m('A',money(b)),m('B',money(b)),m('Total',money(2*b)),m('State','Started')]),frame('Debit executes',mode==='unsafe'?'Debit commits in its own transaction.':'Debit is uncommitted inside the transfer transaction.',[1,2],[m('A',money(b-a)),m('B',money(b)),m('Total shown',money(2*b-a)),m('State',mode==='safe'?'Uncommitted':'Committed')]),frame('Credit operation fails','A simulated RuntimeException occurs before the recipient credit.',[1],[m('A',money(b-a)),m('B',money(b)),m('Total shown',money(2*b-a)),m('State','Error')],'bad')];if(mode==='unsafe'){f.push(frame('Partial update remains','The earlier debit was already committed, so money is missing from the local accounts.',[2],[m('A',money(b-a)),m('B',money(b)),m('Total',money(2*b-a)),m('State','Inconsistent')],'bad'));return result(f,'Account totals no longer reconcile.');}f.push(frame('Transaction rolls back','Spring rolls back the debit as well. The user sees failure, but the database remains consistent.',[1,2],[m('A',money(b)),m('B',money(b)),m('Total',money(2*b)),m('State','Rolled back')],'good'));return result(f,'Atomicity preserved: neither transfer leg committed.');},
 code:[{title:'Service · one atomic transaction',language:'Java',text:`import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
class TransferService {
    private final AccountRepository accounts;

    @Transactional
    public void transfer(long from,long to,long paise) {
        Account sender = accounts.findById(from).orElseThrow();
        Account receiver = accounts.findById(to).orElseThrow();
        sender.debit(paise);
        receiver.credit(paise); // runtime exception rolls both back
    }
}
// Also coordinate concurrent writes (e.g., ordered locks or versions).
// Add rollbackFor = CheckedException.class for selected checked failures.`}],
 interview:'@Transactional tells Spring to manage a transaction around a method invocation, normally through a proxy. Operations commit together or roll back. The default rollback rules cover unchecked exceptions; configure checked exceptions when required.',
 pitfall:'A self-invoked method may bypass Spring’s proxy. The transaction does not make remote HTTP operations atomic and does not automatically prevent every race condition.',
 quiz:quiz('Will @Transactional roll back a third-party card payment made through HTTP?',['Yes, always','No, it only controls enlisted local transactional resources','Yes, if the method is public'],1,'Remote systems require idempotency, compensation, reconciliation, or another distributed consistency mechanism.')
},
{
 id:'breaker',group:'Distributed systems',icon:'⚡',title:'Circuit breaker',difficulty:'Intermediate',tags:['Resilience4j','Failure isolation'],description:'A downstream bank fails repeatedly. Compare try/catch alone with a stateful circuit breaker.',
 nodes:nodes('Client','Circuit breaker','Bank API'),params:[p('threshold','Failure threshold',[2,3,4],3),p('requests','Requests during outage',[5,8,10],8)],
 failure:'A try/catch handles each exception after the expensive downstream call. Repeated requests still hit the failing service.',protection:'Track failures, open the circuit, reject quickly while unhealthy, then allow a limited half-open probe after the wait period.',
 simulate(mode,{threshold:t,requests:n}){let f=[frame('Bank API is unavailable','The client sends sequential requests. The simplified breaker opens after consecutive failures (production configuration usually uses a sliding window).',[0,1,2],[m('Downstream calls',0),m('Failures',0),m('Fast rejects',0),m('Circuit',mode==='safe'?'CLOSED':'None')])];for(let i=1;i<=n;i++){let called=mode==='unsafe'?i:Math.min(i,t),rejected=i-called,st=mode==='safe'?(i>=t?'OPEN':'CLOSED'):'None';f.push(frame('Request '+i+(rejected&&called<i?' — fast rejection':' — bank fails'),rejected&&called<i?'Circuit is open; no outbound call is made. Client receives an immediate fallback/error.':(mode==='safe'&&i===t?'Failure threshold reached. Circuit opens.':'Downstream call fails and exception is handled.'),rejected&&called<i?[0,1]:[1,2],[m('Downstream calls',called),m('Failures',called),m('Fast rejects',rejected),m('Circuit',st)],rejected&&called<i?'warn':'bad'));}
 if(mode==='safe'){f.push(frame('Cooldown: half-open probe','After the configured wait, one probe is permitted. The bank has recovered.',[1,2],[m('Downstream calls',t+1),m('Failures',t),m('Fast rejects',n-t),m('Circuit','HALF_OPEN')],'warn'),frame('Probe succeeds; circuit closes','Normal calls can resume. Earlier failed requests are not magically fulfilled.',[0,1,2],[m('Downstream calls',t+1),m('Failures',t),m('Fast rejects',n-t),m('Circuit','CLOSED')],'good'));return result(f,`Protected ${n-t} outage calls from hitting the bank; service recovered after a successful probe.`);}f.push(frame('Bank recovers','A later request succeeds, but all previous requests hit the unhealthy dependency.',[1,2],[m('Downstream calls',n+1),m('Failures',n),m('Fast rejects',0),m('Circuit','None')],'bad'));return result(f,`All ${n} failed outage requests reached the bank.`);},
 code:[{title:'Spring service · Resilience4j',language:'Java',text:`import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;

@Service
@RequiredArgsConstructor
class BankClient {
    private final BankHttpClient http;

    @CircuitBreaker(name = "bank", fallbackMethod = "unavailable")
    public BankResult check(String ref) { return http.check(ref); }

    BankResult unavailable(String ref, Throwable failure) {
        return BankResult.temporarilyUnavailable(ref);
    }
}`},{title:'application.yml · count window',language:'YAML',text:`resilience4j:
  circuitbreaker:
    instances:
      bank:
        slidingWindowType: COUNT_BASED
        slidingWindowSize: 5
        minimumNumberOfCalls: 5
        failureRateThreshold: 60
        waitDurationInOpenState: 30s
        permittedNumberOfCallsInHalfOpenState: 1
# Configure HTTP timeouts separately.
# Example uses failure rate, not the simplified consecutive-count simulation.`}],
 interview:'A circuit breaker remembers recent failures, unlike a basic try/catch. When the failure threshold is met it opens, stops sending additional calls, and fails fast. After a delay, it allows probe calls in half-open state. It protects resources rather than completing failed requests.',
 pitfall:'A fallback is not a successful payment. Retries and recovery workflows are separate mechanisms; avoid retrying non-idempotent actions blindly.',
 quiz:quiz('What does an OPEN circuit breaker do?', ['Retrieves every failed request and completes it automatically','Rejects new calls before hitting the unhealthy dependency','Retries the bank infinitely'],1,'It prevents further load and returns fast. You need a separate durable recovery or retry strategy if the work must complete.')
},
{
 id:'kafka',group:'Distributed systems',icon:'▦',title:'Kafka duplicate delivery',difficulty:'Advanced',tags:['At-least-once','Idempotent consumer'],description:'A worker commits its business change but crashes before acknowledging Kafka. The same event is delivered again.',
 nodes:nodes('Kafka topic','Order consumer','Orders database'),params:[p('copies','Total deliveries',[2,3,5],2),p('amount','Credit amount',[100,500,1000],500)],
 failure:'The consumer applies the same event every time. At-least-once delivery can duplicate a non-idempotent business effect.',protection:'Claim each event ID with a unique database key, update the order/account in the same DB transaction, then acknowledge.',
 simulate(mode,{copies:n,amount:a}){let f=[frame('Event E-101 delivered','PaymentSettled event contains a credit amount and stable event ID.',[0],[m('Deliveries',1),m('Applied effects',0),m('Credited',money(0)),m('Offset','Pending')]),frame('First processing commits','Database change succeeds. The consumer crashes before its Kafka offset is acknowledged.',[1,2],[m('Deliveries',1),m('Applied effects',1),m('Credited',money(a)),m('Offset','Not committed')],'warn')];for(let i=2;i<=n;i++){const effects=mode==='safe'?1:i;f.push(frame('Redelivery '+i,mode==='safe'?'Event ID already exists. Duplicate business effect is skipped.':'Consumer applies the same credit again.',[0,1,2],[m('Deliveries',i),m('Applied effects',effects),m('Credited',money(effects*a)),m('Offset',i===n?'Committed':'Pending')],mode==='safe'?'good':'bad'));}return result(f,mode==='safe'?'One effect despite multiple deliveries. Safe to acknowledge after durable processing.':`Duplicate effects credited ${money(n*a)} rather than ${money(a)}.`);},
 code:[{title:'Database · consumer inbox',language:'SQL',text:`CREATE TABLE processed_event (
    event_id text PRIMARY KEY
);
INSERT INTO processed_event(event_id)
VALUES (:id) ON CONFLICT DO NOTHING;`},{title:'Transactional service · idempotent event',language:'Java',text:`@Transactional
public void apply(PaymentSettled event) {
    int inserted = processedEvents.claim(event.id());
    if (inserted == 0) return;
    accounts.credit(event.accountId(), event.amountPaise());
    // Claim and credit commit together.
}`},{title:'Listener · acknowledge only after commit',language:'Java',text:`@KafkaListener(topics = "payment-settled")
public void consume(PaymentSettled event, Acknowledgment ack) {
    paymentService.apply(event); // transaction commits before returning
    ack.acknowledge();
}
// Configure container acknowledgment mode and error handler.
// Preserve stable event IDs on retries.`}],
 interview:'Kafka can redeliver a message if a consumer crashes after database commit but before offset commit. I use a unique event ID in a processed-event/inbox table, commit deduplication and the business update together, and acknowledge afterward.',
 pitfall:'Kafka’s exactly-once semantics for Kafka transactions are not a blanket guarantee for side effects in external databases.',
 quiz:quiz('Worker crashes after DB commit but before Kafka acknowledgment. What should happen on redelivery?',['Apply the credit again','Skip already processed event using a durable unique event ID','Delete every Kafka message'],1,'Persist the ID and effect atomically, so reprocessing finds the ID and safely skips the duplicate.')
},
{
 id:'onboarding',group:'Distributed systems',icon:'⇥',title:'20,000-customer onboarding',difficulty:'Advanced',tags:['Async jobs','Outbox','202 Accepted'],description:'A customer onboarding call needs 60 seconds. Keep HTTP request lifetime independent of durable background processing.',
 nodes:nodes('Customer clients','Onboarding API','Queue / workers'),params:[p('customers','Customers',[100,1000,20000],20000),p('workers','Workers',[1,25,100],100)],
 failure:'Holding an HTTP connection during 60-second work exceeds the assumed 30-second client timeout, even with many workers.',protection:'Persist the job and outbox event, return 202 with job ID, process via durable workers, and expose a status endpoint.',
 simulate(mode,{customers:n,workers:w}){const mins=Math.ceil(n/w);let f=[frame('Onboarding requests received',`${n.toLocaleString()} customers. Each job takes one minute. Client timeout is 30 seconds.`,[0],[m('Customers',n.toLocaleString()),m('Workers',w),m('Completed',0),m('HTTP status','Pending')])];if(mode==='unsafe'){f.push(frame('Request waits for service work','Each synchronous handler keeps the connection open while the job runs or waits for a worker.',[1,2],[m('Customers',n.toLocaleString()),m('Workers',w),m('Completed',0),m('HTTP status','Waiting')]),frame('30 seconds: connections time out','No job requiring 60 seconds has completed yet. A timed-out client cannot tell whether onboarding continued.',[0,1],[m('Timeouts',n.toLocaleString()),m('Completed',0),m('Work time',mins+' min*'),m('HTTP status','Timed out')],'bad'));return result(f,'Long-running work is coupled to the HTTP response. *Ideal worker processing time only, not a throughput guarantee.');}
f.push(frame('Persist jobs + outbox events','Each accepted job and its event commit atomically before returning the response.',[1,2],[m('Jobs saved',n.toLocaleString()),m('Workers',w),m('Completed',0),m('HTTP status','Accepted')]),frame('Return 202 + job IDs','Clients receive tracking IDs quickly after durable acceptance; they do not wait a minute per customer. API admission must still be capacity-managed.',[0,1],[m('Jobs queued',n.toLocaleString()),m('Workers',w),m('Completed',0),m('HTTP status','202')],'good'),frame('Workers consume jobs',`First idealized one-minute batch: up to ${Math.min(w,n)} jobs complete. Retry safely if a worker fails.`,[2],[m('Queued',Math.max(0,n-w).toLocaleString()),m('Workers',w),m('Completed',Math.min(n,w).toLocaleString()),m('Elapsed','1 min')]),frame('Processing completes',`At ${w} workers and 1 minute per job, idealized completion time is ceil(${n}/${w}) = ${mins.toLocaleString()} minutes. Clients poll job status.`,[0,2],[m('Queued',0),m('Workers',w),m('Completed',n.toLocaleString()),m('Elapsed',mins.toLocaleString()+' min*')],'good'));return result(f,'HTTP lifetime is separated from job duration. *Idealized worker time; actual capacity, failures and admission latency vary.');},
 code:[{title:'Controller · 202 Accepted',language:'Java',text:`@PostMapping("/onboarding/jobs")
ResponseEntity<JobAccepted> create(@Valid @RequestBody OnboardRequest req) {
    JobAccepted accepted = onboarding.submit(req);
    return ResponseEntity.accepted().body(accepted);
}
@GetMapping("/onboarding/jobs/{id}")
JobStatus get(@PathVariable UUID id) {
    return onboarding.status(id);
}`},{title:'Service · transactional outbox',language:'Java',text:`@Transactional
public JobAccepted submit(OnboardRequest req) {
    OnboardingJob job = jobs.save(OnboardingJob.pending(req));
    outbox.save(OutboxEvent.forJob(job.getId()));
    return new JobAccepted(job.getId(), "PENDING");
}
// Publish outbox asynchronously to a durable queue.
// Workers claim jobs idempotently, record completion, and retry failures.`}],
 interview:'I would decouple HTTP from onboarding. Persist each job, return 202 with a tracking ID, process jobs through a durable queue with bounded workers, and let the client query status. Use an outbox to avoid losing an event after committing the job.',
 pitfall:'@Async alone is in-memory and can lose queued work on process restart. Also protect admission, storage and downstream capacity with backpressure and retries.',
 quiz:quiz('Why not simply increase HTTP timeouts to 20,000 minutes?',['It couples client connections and server resources to long-running work','HTTP has no concept of timeouts','It automatically ensures idempotency'],0,'A durable job model lets work outlive the connection, survives process restarts, and gives clients status visibility.')
},
{
 id:'callback',group:'Distributed systems',icon:'◫',title:'Loan callback state machine',difficulty:'Intermediate',tags:['Enum','Allowed transitions','Idempotency'],description:'A bank first reports APPROVED, then sends a conflicting REJECTED callback. Protect the terminal status.',
 nodes:nodes('Bank callbacks','Loan service','Loan database'),params:[p('second','Second callback',['REJECTED','APPROVED'],'REJECTED')],
 failure:'Unconditional updates let a duplicate or out-of-order callback overwrite a terminal state.',protection:'Allow status changes only from eligible states. Use a conditional update (plus event deduplication for repeated event IDs) so competing callbacks cannot bypass the rule.',
 simulate(mode,{second}){let f=[frame('Loan submitted','Loan 101 starts in SUBMITTED. External bank sends status callbacks.',[0],[m('Loan','101'),m('Status','SUBMITTED'),m('Applied',0),m('Ignored',0)]),frame('First callback: APPROVED','The bank approves the loan. APPROVED is terminal in this example.',[0,1,2],[m('Loan','101'),m('Status','APPROVED'),m('Applied',1),m('Ignored',0)],'good'),frame('Second callback: '+second,mode==='safe'?'UPDATE ... WHERE status=SUBMITTED affects zero rows. The terminal status is preserved; repeated matching status is a no-op and conflicting status is reviewed.':'An unconditional update writes the second callback status.',[0,1,2],[m('Loan','101'),m('Status',mode==='safe'?'APPROVED':second),m('Applied',mode==='safe'?1:2),m('Ignored',mode==='safe'?1:0)],mode==='safe'?'good':second==='REJECTED'?'bad':'warn')];return result(f,mode==='safe'?'Loan stays APPROVED. Conflicting callbacks are detected, not silently accepted.':second==='REJECTED'?'APPROVED was overwritten by REJECTED.':'The status stayed APPROVED, but the duplicate update was unnecessary.');},
 code:[{title:'Enum · fixed legal states',language:'Java',text:`public enum LoanStatus {
    SUBMITTED, APPROVED, REJECTED
}
// Store enum names with @Enumerated(EnumType.STRING).
`},{title:'Repository · atomically enforce state transition',language:'Java',text:`@Modifying(clearAutomatically = true)
@Query("""
    update Loan l set l.status = :target
    where l.id = :id and l.status = :expected
    """)
int transition(@Param("id") long id,
   @Param("expected") LoanStatus expected,
   @Param("target") LoanStatus target);`},{title:'Service · terminal states stay terminal',language:'Java',text:`@Transactional
public void callback(long id, LoanStatus incoming) {
    if (incoming != LoanStatus.APPROVED && incoming != LoanStatus.REJECTED) {
        throw new InvalidTransitionException();
    }
    int updated = loans.transition(id, LoanStatus.SUBMITTED, incoming);
    if (updated == 0) {
        Loan loan = loans.findById(id).orElseThrow();
        if (loan.getStatus() != incoming) {
            audit.recordConflict(id, incoming);
        }
        // duplicate = no-op; conflict = reconcile, never overwrite terminal.
    }
}`}],
 interview:'I model loan statuses as an enum and define allowed state transitions. Rather than only reading and checking status in Java, I enforce the expected state in an atomic database update. Duplicate successful callbacks are no-ops, and conflicting terminal callbacks are reconciled.',
 pitfall:'If genuine correction or reversal events are allowed by the business, design an explicit transition and verification process. Do not blindly block all legitimate state changes.',
 quiz:quiz('Loan is APPROVED, then a REJECTED callback arrives. Which design is safest?', ['Set status directly every time','Use String instead of enum','Conditional transition from SUBMITTED; reconcile invalid transitions'],2,'The database guard protects the state even if callbacks arrive concurrently or out of order.')
},
{
 id:'cache',group:'Distributed systems',icon:'▣',title:'Local cache vs Redis',difficulty:'Intermediate',tags:['Spring Cache','Shared cache','Invalidation'],description:'Two instances cache the same value. Update it on server A and see what server B returns.',
 nodes:nodes('Clients A / B','App caches','Database / Redis'),params:[p('price','Original price',[100,500,1000],500),p('increase','Price increase',[50,100,200],100)],
 failure:'Two in-memory caches are independent. Evicting A’s entry does not invalidate B’s stale entry.',protection:'A shared Redis-backed cache and post-commit invalidation allow both instances to consult the same key. Consistency still depends on the invalidation strategy.',
 simulate(mode,{price:p,increase:d}){let f=[frame('Both servers load the same price',`A and B read ${money(p)} from database and cache it.`,[1,2],[m('Database',money(p)),m('Cache A',money(p)),m('Cache B',money(p)),m('Storage',mode==='safe'?'Redis shared':'Local JVM')]),frame('Price is updated',`Server A commits new price ${money(p+d)} and invalidates its cache key after commit.`,[1,2],[m('Database',money(p+d)),m('Cache A','Evicted'),m('Cache B',mode==='safe'?'Evicted':money(p)),m('Storage',mode==='safe'?'Redis shared':'Local JVM')]),frame('Client reads via server B',mode==='safe'?'Shared key is missing, so B loads the committed DB value and fills Redis.':'B still has its own cached old version and returns it.',[0,1,2],[m('Database',money(p+d)),m('Returned price',money(mode==='safe'?p+d:p)),m('Stale read',mode==='safe'?'No':'Yes'),m('Storage',mode==='safe'?'Redis shared':'Local JVM')],mode==='safe'?'good':'bad')];return result(f,mode==='safe'?'Both instances consult a shared cache key.':'Server B serves stale data until expiration or coordinated invalidation.');},
 code:[{title:'Spring cache abstraction',language:'Java',text:`@Cacheable(cacheNames = "products", key = "#id")
public ProductView get(long id) {
    return repository.findViewById(id).orElseThrow();
}
// Spring Cache is an abstraction, not itself Redis.
// Local ConcurrentMapCacheManager is per JVM.`},{title:'Redis-backed cache configuration',language:'YAML',text:`spring:
  cache:
    type: redis
    redis:
      time-to-live: 5m
  data:
    redis:
      host: localhost
      port: 6379
# Dependencies: spring-boot-starter-cache,
# spring-boot-starter-data-redis. Configure security in production.`},{title:'Invalidate on commit (example)',language:'Java',text:`@Transactional
public void updatePrice(long id, long pricePaise) {
    products.findById(id).orElseThrow().setPricePaise(pricePaise);
    events.publishEvent(new ProductChanged(id));
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
public void invalidate(ProductChanged event) {
    cacheManager.getCache("products").evict(event.id());
}
// Use durable outbox/retry if invalidation must survive a crash.`}],
 interview:'Spring Cache provides annotations and an abstraction. A local cache lives in each JVM and is very fast, but values can diverge between instances. Redis is a separate shared store, with TTL and eviction policies. Spring Cache can use Redis as its backend.',
 pitfall:'Redis does not automatically guarantee database/cache consistency. Handle failed invalidation, expiration, cache stampedes and concurrent reader/writer races.',
 quiz:quiz('Why might a multi-instance application use Redis rather than per-JVM caching?', ['Redis eliminates all consistency problems','Instances share cache keys and can use coordinated invalidation and TTL','Spring cannot cache without Redis'],1,'A shared store solves the per-JVM data isolation problem; an appropriate consistency strategy is still necessary.')
}
];
scenarios.push(...extended);
const groupOrder = ['Spring & Java','Concurrency & DB','REST API design','Persistence & performance','Distributed systems','Reliability & architecture','Messaging & consistency','Security','Observability & operations'];
scenarios.sort((a,b)=>groupOrder.indexOf(a.group)-groupOrder.indexOf(b.group));
export const defaults=s=>Object.fromEntries(s.params.map(x=>[x.key,x.initial]));
