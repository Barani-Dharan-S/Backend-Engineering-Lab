// Deterministic, original learning scenarios. Inputs vary actual modeled outcomes.
const metric=o=>Object.entries(o).map(([k,v])=>[k,String(v)]);
const pc=(key,label,values,initial=values[0])=>({key,label,values,initial});
const nfmt=n=>Number(n).toLocaleString('en-IN');
const rupees=n=>'₹'+nfmt(n);
const f=(title,detail,stats,state='neutral',active=[1,2],nodeStates=[])=>({title,detail,metrics:metric(stats),state,active,nodeStates});
const good=(t,d,s,a)=>f(t,d,s,'good',a);
const bad=(t,d,s,a)=>f(t,d,s,'bad',a);
const warn=(t,d,s,a)=>f(t,d,s,'warn',a);
function lab({id,group,title,tags,difficulty='Intermediate',description,nodes,params,failure,protection,run,code,interview,pitfall,question,options,correct,why}){
 return {id,group,icon:'◆',title,tags,difficulty,description,nodes:nodes.map((name,i)=>({name,symbol:['◈','{ }','▤'][i]})),params,failure,protection,simulate(mode,v){const frames=run(mode,v);return {frames,summary:mode==='safe'?protection:failure}},code:code.map(([title,text,language='Java'])=>({title,text,language})),interview,pitfall,quiz:{question,options,correct,why}};
}
const S='Spring & Java', A='REST API design', D='Persistence & performance', R='Reliability & architecture', K='Messaging & consistency', U='Security', O='Observability & operations';
export const extended=[
lab({
id:'validation',group:S,title:'Request validation · @Valid',tags:['Bean Validation','HTTP 400'],difficulty:'Foundation',description:'A customer request contains an out-of-range age. Separate validation rules from the annotation that triggers them.',nodes:['JSON client','Spring MVC','Service / database'],params:[pc('age','Customer age',[17,30,70],70)],failure:'Constraints declared on the DTO are not automatically checked by this endpoint without validation being triggered.',protection:'@Valid triggers Bean Validation before invoking the controller method; constraints define what is valid.',
run(mode,{age}){const valid=age>=18&&age<=60;return [f('Client submits JSON','Request contains age '+age+'. Business range: 18–60.',{'Age':age,'Rule':'18–60','HTTP':'Pending','Service calls':0},'neutral',[0]),f('Spring deserializes request','@RequestBody converts JSON into a DTO. '+(mode==='safe'?'@Valid invokes the validator.':'The endpoint does not invoke validation.'),{'Age':age,'Validation':mode==='safe'?'Triggered':'Skipped','Service calls':0,'HTTP':'Pending'},'neutral',[1]),mode==='safe'&&!valid?good('Invalid input stopped','Bean Validation detects the range violation. Return 400 with field errors; service is not invoked.',{'HTTP':400,'Age':age,'Service calls':0,'Invalid records':0},[0,1]):(valid?good('Valid customer accepted','Input satisfies the constraints and reaches the service.',{'HTTP':201,'Age':age,'Service calls':1,'Invalid records':0},[1,2]):bad('Invalid request reaches business logic','Without explicit validation elsewhere, the invalid input can be persisted.',{'HTTP':201,'Age':age,'Service calls':1,'Invalid records':1},[1,2]))]},
code:[['DTO · constraints',`import jakarta.validation.constraints.*;
record CustomerRequest(@NotBlank String name,
    @Min(18) @Max(60) int age) {}`],['Controller · trigger validation',`import jakarta.validation.Valid;
@PostMapping("/customers")
ResponseEntity<Customer> create(@Valid @RequestBody CustomerRequest request) {
    return ResponseEntity.status(201).body(service.create(request));
}`]],interview:'Annotations are metadata read by frameworks. @Valid does not itself define validation rules; it requests Bean Validation. @Min and @Max define constraints. Spring MVC invokes the validator and rejects invalid request bodies before controller execution.',pitfall:'Validation is not authorization or all business invariants. For nullable boxed values use @NotNull as appropriate; domain and database constraints still matter.',question:'What actually defines the acceptable age range?',options:['@Valid only','@Min and @Max constraints','@RequestBody'],correct:1,why:'@Valid triggers validation; constraints define rules.'
}),
lab({
id:'interface',group:S,title:'Controller → service interface',tags:['Dependency inversion','Testing'],difficulty:'Foundation',description:'Change a bank provider without coupling the controller to a concrete integration. Observe the contract boundary.',nodes:['REST controller','Payment service contract','Provider implementation'],params:[pc('provider','Requested provider',['HDFC','ICICI','Mock'],'ICICI')],failure:'A controller directly constructs a concrete provider. Switching providers requires changing the controller and complicates isolated tests.',protection:'Inject a service interface with a Spring-selected implementation; controller depends on the contract, not construction.',
run(mode,{provider}){return [f('Payment endpoint receives request','The selected implementation should be '+provider+'.',{'Requested provider':provider,'Controller':'Receives request','Result':'Pending'},'neutral',[0]),f('Resolve dependency',mode==='safe'?'Spring injects an implementation of PaymentService.':'Controller has a hard-coded new HdfcPaymentService().',{'Dependency':mode==='safe'?'Interface':'Concrete HDFC','Requested provider':provider,'Actual provider':mode==='safe'?provider:'HDFC'},'neutral',[1]),(mode==='safe'||provider==='HDFC'?good:bad)('Invoke payment operation',mode==='safe'?'The contract remains stable and the selected provider is used.':'The controller remains coupled to HDFC; a different provider requires code changes.',{'Expected':provider,'Used':mode==='safe'?provider:'HDFC','Correct routing':mode==='safe'||provider==='HDFC'?'Yes':'No'},[1,2])]},
code:[['Contract + implementation',`public interface PaymentService {
    PaymentResult pay(PaymentRequest request);
}
@Service
class HdfcPaymentService implements PaymentService {
    public PaymentResult pay(PaymentRequest request) {
        return bankClient.pay(request);
    }
}`],['Constructor injection',`@RestController
class PaymentController {
    private final PaymentService service;
    PaymentController(PaymentService service) { this.service = service; }
    @PostMapping("/payments")
    PaymentResult pay(@RequestBody PaymentRequest req) {
        return service.pay(req);
    }
}
// If several beans implement the contract, select one with
// @Qualifier, @Primary or an explicit routing strategy.`]],interview:'The interface is a contract, not a mandatory Spring layer. Constructor injection lets the controller depend on an abstraction, makes implementations replaceable, and allows focused unit tests. A concrete service alone is also valid for simple applications.',pitfall:'An interface does not automatically deliver runtime routing or testability. Select the correct bean explicitly; mocks can also substitute concrete classes.',question:'Does Spring require a service interface between every controller and implementation?',options:['Yes, always','No, it is an architectural choice','Yes, only for REST'],correct:1,why:'Interfaces help decoupling but are not a mandatory MVC layer.'
}),
lab({
id:'self-invoke',group:S,title:'@Transactional self-invocation',tags:['Spring AOP','Proxy'],description:'An outer non-transactional method calls a transactional method directly on the same object. See why rollback can fail.',nodes:['Caller','Spring service / proxy','Database'],params:[pc('amount','Debit amount',[100,250,500],250)],failure:'Calling this.inner() bypasses the Spring proxy in standard proxy-based transaction management.',protection:'Move the transactional method to a separate injected bean or put the transaction on the externally called method.',
run(mode,{amount}){return [f('Transfer requested','Account starts at ₹1,000; debit '+rupees(amount)+' before a simulated failure.',{'Balance':rupees(1000),'Proxy':'Idle','Tx':'None'}),f('Outer method calls inner',mode==='safe'?'Call crosses the proxy of the injected bean. Transaction begins.':'Call stays inside the same object. Transaction interceptor is bypassed.',{'Balance':rupees(1000),'Proxy':mode==='safe'?'Intercepted':'Bypassed','Tx':mode==='safe'?'Active':'None'}),f('Debit then exception','Assume the repository write has its own transaction when the outer transaction is absent.',{'Balance view':rupees(1000-amount),'Tx':mode==='safe'?'Uncommitted':'Committed','Error':'RuntimeException'},'warn'),mode==='safe'?good('Rollback','The transaction manager rolls back the debit.',{'Balance':rupees(1000),'Status':'Rolled back'}):bad('Partial write remains','No encompassing transaction exists to undo the committed debit.',{'Balance':rupees(1000-amount),'Status':'Partial commit'})]},
code:[['Separate transactional bean',`@Service
class TransferFacade {
    private final TransferAttempt attempt;
    TransferFacade(TransferAttempt attempt) { this.attempt = attempt; }
    public void transfer(Command c) { attempt.execute(c); }
}
@Service
class TransferAttempt {
    @Transactional
    public void execute(Command c) {
        debit(c);
        credit(c);
    }
}`]],interview:'Spring commonly implements annotations such as @Transactional through an AOP proxy. Calls that pass through the proxy can be intercepted; a same-object invocation does not. I put the transaction boundary on an externally invoked service bean.',pitfall:'Proxy behavior depends on the configured AOP mode. Do not swallow exceptions that should trigger rollback. Avoid relying on private method annotations in proxy mode.',question:'Why can this.transactionalMethod() bypass rollback behavior?',options:['The call bypasses the proxy','Java ignores every annotation','The database never supports transactions'],correct:0,why:'Standard Spring proxy interception occurs at the proxy boundary, not on self-invocation.'
}),
lab({
id:'atomic-counter',group:S,title:'Thread-safe counter',tags:['AtomicInteger','Java concurrency'],difficulty:'Foundation',description:'Several threads increment a shared counter from the same snapshot. Compare count++ with atomic increment.',nodes:['Worker threads','Shared counter','Final result'],params:[pc('threads','Concurrent workers',[2,5,10],5)],failure:'count++ is a read-modify-write sequence. Multiple threads can read the same value and overwrite increments.',protection:'AtomicInteger.incrementAndGet() makes each increment atomic within the JVM.',
run(mode,{threads:n}){return [f('Workers start','All '+n+' workers each increment a shared counter once.',{'Initial':0,'Workers':n,'Expected':n,'Counter':0},'neutral',[0]),f('Update shared state',mode==='safe'?'Atomic increments are serialized by the atomic operation.':'Illustrative interleaving: each worker reads zero before any writes.',{'Workers':n,'Expected':n,'Counter':0,'Operation':mode==='safe'?'Atomic':'Read + write'}),mode==='safe'?good('All increments preserved','Every increment contributes to the counter.',{'Expected':n,'Actual':n,'Lost':0}):bad('Lost increments','Each worker writes 1, replacing the others’ result.',{'Expected':n,'Actual':1,'Lost':n-1})]},
code:[['Atomic counter',`import java.util.concurrent.atomic.AtomicInteger;
class Metrics {
    private final AtomicInteger requests = new AtomicInteger();
    int record() { return requests.incrementAndGet(); }
}`],['Alternative monitor',`class Counter {
    private int value;
    public synchronized int increment() { return ++value; }
}`]],interview:'A race condition occurs when concurrent execution changes the result. AtomicInteger makes simple read-modify-write updates atomic; synchronized protects a wider critical section. Both are JVM-local.',pitfall:'volatile only guarantees visibility/order for the variable, not atomicity of count++. For cross-instance counts use an appropriate shared store or database.',question:'Is volatile int count sufficient to make count++ atomic?',options:['Yes','No, it remains read-modify-write','Only on Linux'],correct:1,why:'Use an atomic primitive or a suitable lock.'
}),
lab({
id:'executor',group:S,title:'Thread pool exhaustion',tags:['ExecutorService','Backpressure'],description:'A burst of long-running tasks overwhelms a small JVM. Compare unbounded queuing with bounded admission.',nodes:['Incoming jobs','Executor pool','Workers / queue'],params:[pc('jobs','Jobs arriving at once',[100,500,2000],500),pc('workers','Workers',[10,25,50],25)],failure:'An unbounded in-memory queue accepts all work and may cause excessive wait times or heap pressure.',protection:'Bound the queue and reject or defer excess requests explicitly; durable work belongs in a persistent queue.',
run(mode,{jobs:n,workers:w}){let capacity=w*4;let running=Math.min(n,w),queued=mode==='safe'?Math.min(n-running,capacity):n-running,rejected=n-running-queued;return [f('Burst arrives',nfmt(n)+' tasks arrive at once; '+w+' workers are available.',{'Jobs':nfmt(n),'Workers':w,'Running':0,'Queued':0}),f('Executor admission',mode==='safe'?'The bounded queue admits at most '+capacity+' waiting tasks.':'The executor keeps admitting tasks into the unbounded queue.',{'Running':running,'Queued':nfmt(queued),'Rejected / deferred':rejected,'Capacity':mode==='safe'?capacity:'Unbounded'},'warn'),(mode==='safe'?good:bad)('Queue state',mode==='safe'?'Return a bounded overload response or persist the excess for later processing.':'Queued work and memory grow with traffic; callers may time out.',{'Running':running,'Queued':nfmt(queued),'Rejected / deferred':nfmt(rejected),'Max ideal batches':Math.ceil((running+queued)/w)})]},
code:[['Bounded executor',`ThreadPoolExecutor pool = new ThreadPoolExecutor(
    25, 25, 0L, TimeUnit.MILLISECONDS,
    new ArrayBlockingQueue<>(100),
    new ThreadPoolExecutor.AbortPolicy());
try { pool.execute(task); }
catch (RejectedExecutionException e) {
    // Return 503/429 or durably defer, depending on semantics.
}`]],interview:'Thread pools reuse workers and bound concurrency. I choose a bounded queue, timeout and rejection policy based on capacity, monitor queue depth and saturation, and avoid losing important work by persisting it.',pitfall:'A queue inside one JVM is not durable; CallerRunsPolicy can block the submitting request. Tune pool size with measurements and downstream capacity.',question:'What happens when an unbounded executor queue receives work faster than workers finish?',options:['Queue and delay can grow without bound','Executors magically create infinite CPU','All tasks are instantly rejected'],correct:0,why:'Bounded admission prevents uncontrolled backlog and clarifies overload behavior.'
}),
lab({
id:'exception-advice',group:A,title:'Global exception handling',tags:['@RestControllerAdvice','Error contract'],difficulty:'Foundation',description:'Different errors reach an API: invalid input, missing resource, or unexpected database failure. Return a consistent safe response.',nodes:['API client','Controller / service','Error handler'],params:[pc('error','Injected error',['Not found','Validation','Database failure'],'Database failure')],failure:'Uncaught or inconsistent exception responses can expose internal information and make clients handle arbitrary formats.',protection:'Map known failures to clear status codes and a consistent error schema; unexpected failures return a safe 500 and log diagnostic information privately.',
run(mode,{error}){const code=error==='Not found'?404:error==='Validation'?400:500;return [f('Request executes','Simulated error: '+error+'.',{'Error':error,'HTTP':'Pending','Body':'—'}),f('Exception propagates',mode==='safe'?'A centralized advice class selects an exception handler.':'Each controller handles exceptions inconsistently or lets the framework default respond.',{'Handler':mode==='safe'?'Global advice':'Unmapped','Error':error}),mode==='safe'?good('Return structured response','Response contains a stable error code, safe message and request ID.',{'HTTP':code,'Schema':'Problem detail','Stack trace':'Not exposed'}):bad('Unreliable error contract','An uncaught exception may return a generic 500 or inconsistent framework response.',{'HTTP':500,'Schema':'Unspecified','Stack trace':'Risk if enabled'})]},
code:[['Centralized error mapping',`@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(CustomerNotFound.class)
    ProblemDetail notFound(CustomerNotFound e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Customer not found");
    }
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        log.error("Unexpected request failure", e);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR,
            "Request failed");
    }
}
// Map MethodArgumentNotValidException separately to 400 with field errors.`]],interview:'I centralize exception mapping with @RestControllerAdvice so controllers remain focused on business logic. Known failures use appropriate HTTP status and machine-readable errors. Unexpected failures are logged internally, not exposed to clients.',pitfall:'Log safely: never leak passwords, access tokens or sensitive request data. Avoid returning 200 for business errors.',question:'A requested customer does not exist. Which status is appropriate?',options:['200 with stacktrace','404','Always 500'],correct:1,why:'404 communicates that the requested resource could not be found.'
}),
lab({
id:'pagination',group:A,title:'Offset vs cursor pagination',tags:['Stable ordering','Keyset'],description:'New transactions arrive between pages while a client scrolls. Offset pagination can repeat previous records.',nodes:['Feed client','Pagination API','Transaction table'],params:[pc('pageSize','Page size',[3,5,10],5),pc('newRows','New rows inserted',[1,2,3],2)],failure:'A new record shifts offset positions. Page 2 can contain rows already shown on page 1.',protection:'Use a bookmark based on a stable unique ordering (created_at plus ID) and fetch rows strictly after that cursor.',
run(mode,{pageSize:k,newRows:n}){const initial=Array.from({length:k},(_,i)=>100-i);const page2=mode==='safe'?Array.from({length:k},(_,i)=>100-k-i):Array.from({length:k},(_,i)=>100+n-k-i);const dup=page2.filter(x=>initial.includes(x)).length;return [f('Read page 1','Newest IDs first: '+initial.join(', ')+'.',{'Page size':k,'Last ID':initial.at(-1),'Duplicates':0}),f('New transactions inserted',n+' newer records arrive and shift physical result offsets.',{'New rows':n,'Cursor':initial.at(-1),'Offset':k},'warn'),(mode==='safe'?good:bad)('Read page 2','Returned IDs: '+page2.join(', ')+'.',{'Page size':k,'Duplicates':dup,'First ID':page2[0],'Strategy':mode==='safe'?'Cursor':'Offset'})]},
code:[['Keyset SQL',`SELECT id, created_at, amount
FROM payment
WHERE merchant_id = :merchant
  AND (created_at, id) < (:cursor_time, :cursor_id)
ORDER BY created_at DESC, id DESC
LIMIT :page_size;`,'SQL'],['Matching index',`CREATE INDEX payment_merchant_feed
ON payment (merchant_id, created_at DESC, id DESC);`,'SQL']],interview:'Offset is simple, but expensive offsets and concurrent inserts can produce duplicates or skips. Cursor pagination uses the last sort key plus a tie-breaker ID, enabling consistent forward navigation with a matching index.',pitfall:'Cursor pagination does not give a fully immutable snapshot; edits to sort columns, deletions and differing filters still need clear semantics.',question:'Why include ID in a cursor ordered by creation time?',options:['To handle equal timestamps deterministically','To encrypt the cursor','To make the database read all rows'],correct:0,why:'A unique tie-breaker creates a deterministic order.'
}),
lab({
id:'api-version',group:A,title:'Backward-compatible API changes',tags:['Contract evolution','Versioning'],description:'A mobile client expects an old response field. Deploy a new API without breaking older clients.',nodes:['Old/new mobile apps','REST API','Contract'],params:[pc('oldClients','Old clients still active',[10,100,1000],100)],failure:'Removing or renaming a required field in-place breaks clients compiled against the old contract.',protection:'Keep compatible fields or introduce a new API version, with migration, contract tests and a deprecation window.',
run(mode,{oldClients:n}){return [f('Existing clients use v1','Clients expect customerName in the response.',{'Old clients':n,'Expected field':'customerName','Errors':0}),f('New design deploys','New shape uses displayName. '+(mode==='safe'?'v1 still includes customerName.':'The field is renamed for all callers.'),{'Old contract':mode==='safe'?'Preserved':'Changed','New field':'displayName','Old clients':n}), (mode==='safe'?good:bad)('Old clients read response',mode==='safe'?'Both contract versions work while clients migrate.':'Old app cannot parse its required customerName field.',{'Old clients':n,'Broken clients':mode==='safe'?0:n,'Contract':mode==='safe'?'Compatible':'Breaking'})]},
code:[['Explicit version boundary',`@GetMapping("/v1/customers/{id}")
CustomerV1 getV1(@PathVariable long id) {
    return mapper.toV1(service.find(id));
}
@GetMapping("/v2/customers/{id}")
CustomerV2 getV2(@PathVariable long id) {
    return mapper.toV2(service.find(id));
}
// Keep domain logic shared; DTOs represent different contracts.`]],interview:'I separate API contracts from persistence models. Prefer additive compatible changes, introduce a version for breaking changes, test consumers, and communicate deprecation and migration timelines.',pitfall:'Adding a field can still break strict consumers. Never assume all mobile clients update instantly; validate contracts.',question:'What is the safest change for existing clients?',options:['Rename required response field immediately','Keep v1 contract while adding v2','Return inconsistent shapes randomly'],correct:1,why:'A version boundary lets old and new clients coexist.'
}),
lab({
id:'rate-limit',group:A,title:'API rate limiting',tags:['Token bucket','429'],description:'A burst of traffic threatens a downstream service. Limit accepted work instead of allowing every call.',nodes:['Client requests','API gateway','Downstream service'],params:[pc('requests','Requests in one interval',[20,100,500],100),pc('limit','Allowed per interval',[10,25,50],25)],failure:'No admission limit allows the full burst to reach a capacity-constrained backend.',protection:'Rate limit per appropriate identity or resource with atomic shared counters when multiple gateways are involved. Return 429 and retry guidance.',
run(mode,{requests:n,limit:l}){let a=mode==='safe'?Math.min(n,l):n;return [f('Traffic burst',n+' requests arrive in one modeled interval.',{'Arrived':n,'Limit':l,'Forwarded':0}),f('Gateway evaluates quota',mode==='safe'?'The quota permits at most '+l+' requests.':'No limiter checks capacity.',{'Allowed':a,'Over limit':Math.max(0,n-l),'Rejected':n-a}), (mode==='safe'?good:bad)('Downstream receives traffic',mode==='safe'?'Excess requests receive 429.':'All requests compete for backend resources.',{'Forwarded':a,'429 responses':n-a,'Over capacity':Math.max(0,a-l)})]},
code:[['Spring Cloud Gateway route filter',`spring:
  cloud:
    gateway:
      routes:
        - id: payment-api
          uri: lb://payment-service
          predicates:
            - Path=/payments/**
          filters:
            - name: RequestRateLimiter
              args:
                redis-rate-limiter.replenishRate: 25
                redis-rate-limiter.burstCapacity: 50
# Configure a trusted, authenticated KeyResolver.
`,'YAML']],interview:'A rate limiter enforces request quotas to protect capacity and fairness. A token bucket allows controlled bursts; excess calls return 429. I scope the key appropriately and use distributed atomic storage when gateways scale horizontally.',pitfall:'Client-controlled headers are not trustworthy identities. A rate limiter is not a substitute for timeouts, bulkheads or authentication.',question:'Which status normally communicates a client exceeded its request quota?',options:['429 Too Many Requests','404','201'],correct:0,why:'429 tells clients to slow down; Retry-After may indicate when to retry.'
}),
lab({
id:'gateway',group:A,title:'API gateway & routing',tags:['Routing','Cross-cutting concerns'],description:'A frontend calls several independently deployed microservices. Centralize routing and edge checks.',nodes:['Web / mobile client','Gateway','Target services'],params:[pc('services','Backend services',[3,5,10],5)],failure:'Direct public endpoints force the client to track each service and duplicate edge policy across services.',protection:'Use a gateway for routing, common authentication checks, rate limits and correlation; services still enforce their own authorization.',
run(mode,{services:n}){return [f('Client requests APIs',n+' services expose different resources.',{'Services':n,'Client endpoints':mode==='safe'?1:n,'Requests':0}),f('Route request',mode==='safe'?'Gateway resolves the route, checks token and forwards.':'Client knows every backend URL and each service must implement edge concerns.',{'Routing':mode==='safe'?'Gateway':'Client','Public entry points':mode==='safe'?1:n,'Policies':mode==='safe'?'Central edge':'Duplicated'}),good('Request reaches service','Controllers handle resources and the service validates object-level access.',{'Services':n,'Public entry points':mode==='safe'?1:n,'Service checks':'Required'})]},
code:[['Example routes',`spring:
  cloud:
    gateway:
      routes:
        - id: order
          uri: lb://order-service
          predicates:
            - Path=/orders/**
        - id: inventory
          uri: lb://inventory-service
          predicates:
            - Path=/inventory/**
`,'YAML']],interview:'An API gateway gives clients a stable ingress point, routing requests to services and handling edge concerns such as authentication and rate limiting. It should not become a monolith of business logic; downstream services must still authorize access.',pitfall:'Gateway can be a bottleneck or single point of failure unless replicated. It does not make network calls free or replace service-level security.',question:'Should services trust every request merely because it came through a gateway?',options:['Yes','No; verify resource authorization and trusted identity','Only for POST'],correct:1,why:'Gateway checks are defense-in-depth, not a replacement for resource authorization.'
}),
];
extended.push(
lab({
id:'nplusone',group:D,title:'Hibernate N+1 queries',tags:['JPA','Fetch joins','DTO'],description:'Load orders and their customer names in a loop. Compare lazy-loading query explosion with a planned fetch.',nodes:['Orders API','Hibernate ORM','SQL database'],params:[pc('rows','Orders on page',[10,50,100],50)],failure:'Loading N orders and then separately accessing an unfetched relation can issue N additional SQL queries.',protection:'Fetch only the required relationship or project a DTO using a single explicit query; inspect generated SQL.',
run(mode,{rows:n}){return [f('Read orders','Load '+n+' orders. One SQL query selects the page.',{'Orders':n,'Queries':1,'Related data':'Unloaded'}),f('Access customer data',mode==='safe'?'The explicit join/DTO query returns the required customer data in the same SQL statement.':'Illustrative case: every order references a different unfetched customer.',{'Orders':n,'Additional queries':mode==='safe'?0:n,'Queries total':mode==='safe'?1:n+1},'warn'),(mode==='safe'?good:bad)('Build response','The client gets the same shape; the SQL count differs.',{'Rows':n,'SQL queries':mode==='safe'?1:n+1,'Avoided queries':mode==='safe'?n:0})]},
code:[['Repository · DTO projection',`@Query("""
  select new com.example.OrderView(o.id, c.name, o.total)
  from Order o join o.customer c
  """)
Page<OrderView> findViews(Pageable pageable);
// A Page may also execute a count query; measure actual SQL.
`],['Alternative fetch join',`@Query("select o from Order o join fetch o.customer where o.id = :id")
Optional<Order> findWithCustomer(@Param("id") long id);`]],interview:'N+1 means one query loads the parent records and additional queries load relations. I inspect SQL, choose a DTO or fetch join for the use case, and avoid fetching every relation eagerly.',pitfall:'Pagination with collection fetch joins can be problematic. DTO pagination or a two-step ID query is often safer; caches and batching also affect the exact count.',question:'Fetching 50 distinct lazy customers after one order query can produce how many queries?',options:['1','51','1000'],correct:1,why:'One parent query plus 50 relation queries under the stated assumptions.'
}),
lab({
id:'indexes',group:D,title:'Slow queries & composite indexes',tags:['EXPLAIN','Query optimization'],description:'Retrieve recent payments for one merchant from a large table. Compare an illustrative full scan with a selective indexed access path.',nodes:['Payments API','Query planner','Database pages'],params:[pc('rows','Table rows',[10000,100000,1000000],1000000),pc('matches','Merchant matches',[10,100,1000],100)],failure:'An unindexed filter/order can force large scans and sorting as the table grows.',protection:'Use an appropriate composite index and verify the real plan with EXPLAIN ANALYZE on representative data.',
run(mode,{rows:n,matches:k}){const candidates=mode==='safe'?k:n;return [f('Query latest payments','Find payments for merchant 42 ordered by recent time and unique ID.',{'Table rows':nfmt(n),'Merchant rows':k,'Limit':10}),f('Planner chooses access path',mode==='safe'?'Composite index starts with merchant_id and follows requested ordering.':'Illustrative plan scans the entire table and filters merchant rows.',{'Candidates modeled':nfmt(candidates),'Access':mode==='safe'?'Index range':'Full scan','Sort':mode==='safe'?'Order available':'Possible sort'}),(mode==='safe'?good:bad)('Return 10 rows','This is an educational access-path comparison, not a measured database runtime.',{'Returned':10,'Candidates modeled':nfmt(candidates),'Selectivity':(100*k/n).toFixed(3)+'%'})]},
code:[['Query and matching index',`SELECT id, amount, created_at
FROM payment
WHERE merchant_id = :merchant
ORDER BY created_at DESC, id DESC LIMIT 10;

CREATE INDEX payment_feed
ON payment (merchant_id, created_at DESC, id DESC);
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;`,'SQL']],interview:'I inspect slow query plans rather than blindly adding indexes. A composite index should align with selective filter columns and ordering. Verify actual scans, sorts, row estimates and buffer use before and after.',pitfall:'Indexes consume storage and increase write cost. The optimizer may still choose a sequential scan; do not treat candidate counts as literal I/O or latency.',question:'Why place merchant_id first in the composite index?',options:['It is the equality filter','Because IDs always need encryption','To prevent all writes'],correct:0,why:'The index can seek to the merchant and then traverse the sorted entries.'
}),
lab({
id:'isolation',group:D,title:'Non-repeatable reads & isolation',tags:['Read committed','Repeatable read'],description:'A report reads the same balance twice while another transaction commits. Observe each isolation model.',nodes:['Report transaction','Concurrent updater','Database snapshots'],params:[pc('change','Concurrent credit',[100,250,500],250)],failure:'At READ COMMITTED, separate reads in a transaction may see different committed snapshots.',protection:'Use repeatable-read snapshot semantics when the report needs consistent reads; use stronger guards for concurrent writes.',
run(mode,{change:d}){return [f('Report begins','Transaction T1 reads balance ₹1,000.',{'Read #1':rupees(1000),'Read #2':'Pending','Committed balance':rupees(1000)}),f('T2 commits credit','T2 adds '+rupees(d)+' and commits while T1 remains open.',{'Read #1':rupees(1000),'Committed balance':rupees(1000+d),'Read #2':'Pending'},'warn'),(mode==='safe'?good:bad)('T1 reads again',mode==='safe'?'A repeatable-read snapshot sees the original balance for this report.':'Read committed sees the newly committed value in its next statement.',{'Read #1':rupees(1000),'Read #2':rupees(mode==='safe'?1000:1000+d),'Committed balance':rupees(1000+d),'Repeatable':mode==='safe'?'Yes':'No'})]},
code:[['Report transaction',`@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public Summary report(long id) {
    AccountView initial = repository.findView(id);
    // More queries using the consistent database snapshot.
    return buildSummary(initial, repository.findTransactions(id));
}`]],interview:'Isolation governs visibility across concurrent transactions. In PostgreSQL read committed uses a statement snapshot; repeatable read keeps a stable transaction snapshot. For cross-row write invariants, use explicit locking, guarded updates or serializable retries.',pitfall:'Repeatable read is not a universal cure for write skew. Longer snapshots can have operational cost; semantics vary by database.',question:'At read committed, can two SELECTs in the same transaction see different committed values?',options:['Yes','No, never','Only if the database crashes'],correct:0,why:'Each statement can observe a newer committed snapshot.'
}),
lab({
id:'refund-limit',group:D,title:'Concurrent refund limit',tags:['Ledger','Cross-row invariant','Pessimistic lock'],description:'Two refund requests compete for the same remaining refundable amount.',nodes:['Refund clients A/B','Refund service','Payment + refunds DB'],params:[pc('refund','Amount per request',[200,300,400],400)],failure:'Reading the total refunded and inserting a new refund separately allows both requests to pass using the same stale total.',protection:'Lock the parent payment row in each refund transaction before computing the total. Accept only if remaining amount covers the request.',
run(mode,{refund:r}){let total=500;let second=mode==='unsafe'||1000-(total+r)>=r, final=total+r+(second?r:0);return [f('Two refund requests','Payment ₹1,000, existing refunds ₹500; A and B each ask '+rupees(r)+'.',{'Payment':'₹1,000','Already refunded':'₹500','Remaining':'₹500'}),f('A reserves refund',mode==='safe'?'A locks the payment and inserts its refund. B waits.':'A and B both initially read remaining ₹500; A inserts.',{'Total refunded':rupees(total+r),'Remaining':rupees(1000-total-r),'A':'Accepted','B':mode==='safe'?'Waiting':'Stale read'}), (final<=1000?good:bad)('B evaluates refund',mode==='safe'?'B locks and rechecks the latest total.':'B trusts its earlier read.',{'Total refunded':rupees(final),'Remaining':rupees(1000-final),'B':second?'Accepted':'Rejected','Invariant':final<=1000?'Preserved':'Broken'})]},
code:[['Lock parent, then sum',`@Transactional(isolation = Isolation.READ_COMMITTED)
public void refund(long paymentId, long amountPaise) {
    Payment p = payments.findForUpdate(paymentId).orElseThrow();
    long refunded = refunds.totalForPayment(paymentId);
    if (amountPaise <= 0 || amountPaise > p.getAmountPaise()-refunded)
        throw new RefundLimitException();
    refunds.save(Refund.pending(p, amountPaise));
}
// Every refund writer follows this lock protocol.
`],['Repository query',`@Query("select coalesce(sum(r.amountPaise),0) from Refund r where r.payment.id=:id and r.status in ('PENDING','SUCCESS')")
long totalForPayment(@Param("id") long paymentId);`]],interview:'The invariant is total reserved and successful refunds cannot exceed the original payment. Lock the parent before computing the sum and inserting, use consistent states and retry safely. Reserve locally before processing a remote provider.',pitfall:'A row-level CHECK cannot enforce an aggregate across child rows. A parent @Version does not protect child-only inserts unless the parent version changes.',question:'Where should the race protection live when multiple API instances create refunds?',options:['In a JVM-local synchronized method only','In the shared DB transaction','In the frontend button'],correct:1,why:'Every writer must coordinate on shared state.'
}),
lab({
id:'ledger',group:D,title:'Double-entry ledger integrity',tags:['Debit/credit','Append-only','Reversal'],description:'A payment posts accounting entries. Prevent an incomplete transaction from violating the debit/credit invariant.',nodes:['Payment command','Ledger service','Journal entries'],params:[pc('amount','Payment amount',[100,500,1000],500)],failure:'Writing only one journal leg leaves the ledger unbalanced.',protection:'Post balanced entries in one transaction, validate total debits equal total credits, and use reversals instead of mutating posted history.',
run(mode,{amount:a}){return [f('Prepare posting','Transfer '+rupees(a)+' between two internal accounts.',{'Debit':rupees(0),'Credit':rupees(0),'Difference':rupees(0)}),f('Debit leg prepared','A failure occurs before the credit leg is posted.',{'Debit':rupees(a),'Credit':rupees(0),'Difference':rupees(a),'State':mode==='safe'?'Uncommitted':'Committed'},'warn'),mode==='safe'?good('Reject unbalanced journal','Rollback incomplete journal, so no orphan ledger leg remains.',{'Debit':rupees(0),'Credit':rupees(0),'Difference':rupees(0),'State':'Rolled back'}):bad('Orphan debit remains','Committed debit has no matching credit.',{'Debit':rupees(a),'Credit':rupees(0),'Difference':rupees(a),'State':'Unbalanced'})]},
code:[['Posting service',`@Transactional
public void post(JournalCommand cmd) {
    long debits = cmd.entries().stream()
        .filter(e -> e.side() == Side.DEBIT).mapToLong(Entry::paise).sum();
    long credits = cmd.entries().stream()
        .filter(e -> e.side() == Side.CREDIT).mapToLong(Entry::paise).sum();
    if (debits != credits || debits <= 0) throw new UnbalancedJournal();
    Journal journal = journals.save(Journal.from(cmd));
    entries.saveAll(journal.entries()); // append, don't overwrite posted entries
}`]],interview:'A double-entry ledger is an append-only journal of balanced accounting legs. Each journal must have equal debits and credits in the same currency. Persist atomically, attach an idempotent business reference and correct mistakes with reversal entries.',pitfall:'Debit and credit effects differ across account types. Use integer minor units or an explicit decimal convention and separate currency balances. Add database-level safeguards where needed.',question:'What is the invariant for each same-currency journal?',options:['Debits must equal credits','Debit entry must always be negative','No journal may contain more than one entry'],correct:0,why:'Balanced legs preserve accounting integrity.'
}),
lab({
id:'pool',group:D,title:'Database connection pool saturation',tags:['HikariCP','Capacity'],description:'Slow queries tie up database connections while incoming requests wait. Contrast unlimited concurrent demand with bounded admission.',nodes:['HTTP requests','Connection pool','Database'],params:[pc('requests','Concurrent DB requests',[30,100,300],100),pc('pool','Connection pool size',[10,20,40],20)],failure:'Holding scarce connections across slow operations produces queueing, acquisition timeouts and cascading latency.',protection:'Keep DB transactions short, bound concurrent DB work and shed or defer excess demand. Right-size the pool from measured DB capacity.',
run(mode,{requests:n,pool:c}){let busy=Math.min(n,c);return [f('Concurrent requests arrive',n+' requests need a connection; pool has '+c+'.',{'Demand':n,'Pool':c,'Busy':0}),f('Connections checked out','Assume DB operation remains slow and active connections stay busy.',{'Busy':busy,'Available':c-busy,'Waiting':mode==='safe'?0:n-busy,'Deferred':mode==='safe'?n-busy:0},'warn'),(mode==='safe'?good:bad)('Handle saturation',mode==='safe'?'Admission caps active DB operations; excess demand is rejected or durably queued.':'Waiters can exceed acquisition deadline, tying up request threads.',{'Busy':busy,'Waiting':mode==='safe'?0:n-busy,'Deferred':mode==='safe'?n-busy:0,'At risk':mode==='safe'?0:n-busy})]},
code:[['Pool settings (illustrative)',`spring:
  datasource:
    hikari:
      maximum-pool-size: 20
      connection-timeout: 2000
      leak-detection-threshold: 10000
# Tune based on measured DB capacity, not request count.
`,'YAML'],['Keep remote calls outside lock scope',`public void process(long id) {
    Reservation r = reservationService.reserve(id); // short transaction
    BankResult result = bankClient.call(r.reference()); // outside txn
    reservationService.complete(id, result); // short transaction
}`]],interview:'A connection pool bounds simultaneous database connections. If requests wait for connections, inspect slow queries, transaction duration, leak metrics and database load. Tune after measurement; use bounded admission rather than blindly raising maximum pool size.',pitfall:'A pool of 100 on ten instances may create 1,000 connections. Limit globally and choose timeout budgets based on SLA.',question:'Does increasing Hikari pool size always fix DB saturation?',options:['Yes','No, it can worsen load on the database','It removes the need for indexes'],correct:1,why:'Database capacity, query cost and concurrency all matter.'
}),
lab({
id:'replica-lag',group:D,title:'Read-after-write & replica lag',tags:['Primary replica','Eventual consistency'],description:'A user updates a profile and immediately reads it through a lagging replica.',nodes:['Client','Read/write router','Primary + replica'],params:[pc('lag','Replica lag (ms)',[100,500,2000],500),pc('delay','Read after write (ms)',[0,200,1000],0)],failure:'A read replica can return the old value immediately after a successful primary write.',protection:'Route consistency-sensitive reads to the primary (or wait for a verified replica replay position); use replicas for tolerant queries.',
run(mode,{lag,delay}){const fresh=mode==='safe'||delay>=lag;return [f('Write profile','Primary stores new profile name and returns success.',{'Primary':'New','Replica':'Old','Lag (ms)':lag}),f('Read shortly afterward','Read starts '+delay+' ms after write. Replica modeled lag '+lag+' ms.',{'Primary':'New','Replica':delay>=lag?'New':'Old','Read route':mode==='safe'?'Primary':'Replica'}), (fresh?good:bad)('Return profile',fresh?'The user sees the committed profile.':'The user sees stale data despite successful write.',{'Response':fresh?'New':'Old','Stale':fresh?'No':'Yes','Lag (ms)':lag})]},
code:[['Choose consistency-sensitive read path',`public ProfileView profileAfterUpdate(long id) {
    // Use a primary-bound repository/data source for read-your-writes.
    return primaryProfiles.findViewById(id).orElseThrow();
}
public Page<ProfileView> search(Pageable page) {
    // Use replicas only when this query tolerates staleness.
    return replicaProfiles.findAllViews(page);
}`]],interview:'Read replicas can lag. For read-your-writes I route critical immediate reads to the primary or enforce a replication watermark. Other read-heavy endpoints may tolerate eventual consistency.',pitfall:'A fixed sleep is not a correctness guarantee; lag fluctuates. Primary routing adds load. Design consistency per operation.',question:'A user must see their just-committed payment status immediately. What route is safest?',options:['Random lagging replica','Primary or verified caught-up replica','Cached old value'],correct:1,why:'The read path must provide the needed consistency.'
}),
lab({
id:'batch',group:D,title:'Batch inserts & chunking',tags:['JPA batching','JDBC'],description:'A bulk upload inserts thousands of records. Compare per-row round trips against measured chunk batching.',nodes:['CSV import','Batch service','Database'],params:[pc('rows','Records',[100,1000,10000],10000),pc('chunk','Batch size',[25,100,500],100)],failure:'One insert round trip per item and a huge persistence context can waste time and memory.',protection:'Batch writes in bounded chunks, clear persistence context and track chunk-level progress; choose atomicity semantics explicitly.',
run(mode,{rows:n,chunk:c}){let batches=mode==='safe'?Math.ceil(n/c):n;return [f('Upload accepted','Import '+nfmt(n)+' valid rows.',{'Rows':nfmt(n),'Chunk size':c,'Processed':0}),f('Prepare writes',mode==='safe'?'Group rows into JDBC batches of up to '+c+'.':'Each record is handled as a separate write operation.',{'Write groups':nfmt(batches),'Max rows/group':mode==='safe'?c:1,'Remaining':nfmt(n)}),good('Complete modeled batch','Actual JDBC batching depends on driver, ORM strategy and configuration.',{'Inserted':nfmt(n),'Write groups':nfmt(batches),'Groups saved':nfmt(n-batches)})]},
code:[['JPA batch configuration',`spring:
  jpa:
    properties:
      hibernate.jdbc.batch_size: 100
      hibernate.order_inserts: true
`,'YAML'],['Chunk transaction',`@Transactional
public void insertChunk(List<Customer> chunk) {
    for (Customer c : chunk) entityManager.persist(c);
    entityManager.flush();
    entityManager.clear();
}
// Caller submits bounded chunks with explicit retry/idempotency.
// Verify batching for your identifier strategy and driver.
`]],interview:'Batching reduces network round trips and persistence-context growth. I process bounded chunks with progress and retry semantics, enable JDBC batching where supported, and verify actual SQL and throughput.',pitfall:'IDENTITY ID generation and driver details can disable or reduce batching. Chunking changes atomicity: handle partial completion and duplicates explicitly.',question:'Why flush and clear a large JPA import periodically?',options:['Reduce persistence-context growth','Disable all constraints','Avoid database commits forever'],correct:0,why:'Bounded managed entities reduce memory pressure.'
})
);
extended.push(
lab({
id:'timeout',group:R,title:'Downstream timeout budget',tags:['HTTP client','Deadline'],description:'A service makes a slow downstream call while the client waits. Limit the time spent on remote calls.',nodes:['Client deadline','Order service','Bank API'],params:[pc('duration','Downstream latency (ms)',[200,1500,6000],6000),pc('budget','Request budget (ms)',[1000,2000,3000],2000)],failure:'Without an appropriate downstream timeout, the upstream request can outlive its client deadline and consume scarce resources.',protection:'Propagate a request deadline and select bounded connect/read timeouts within the remaining budget. Handle uncertainty around effects explicitly.',
run(mode,{duration:d,budget:b}){let t=mode==='safe'?Math.floor(b*.8):d;let waited=Math.min(d,t),success=d<=t;return [f('Client request starts','Client budget '+b+' ms; dependency latency '+d+' ms.',{'Deadline (ms)':b,'Downstream (ms)':d,'Elapsed (ms)':0}),f('Service calls downstream',mode==='safe'?'Allow '+t+' ms for this modeled dependency, leaving response overhead.':'No dependency-specific deadline in this example.',{'Call budget (ms)':mode==='safe'?t:'Unbounded','Elapsed (ms)':waited,'Caller deadline (ms)':b}), (waited<=b?good:bad)('Result or timeout',success?(waited>b?'Dependency eventually responds after the client stopped waiting.':'Dependency responds inside the budget.'):'Dependency exceeds budget; service returns controlled timeout/failure.',{'Elapsed (ms)':waited,'Client timed out':waited>b?'Yes':'No','Outcome':success?'Response':'Dependency timeout'})]},
code:[['RestClient with bounded timeouts',`@Bean
RestClient bankRestClient() {
    SimpleClientHttpRequestFactory factory =
        new SimpleClientHttpRequestFactory();
    factory.setConnectTimeout(Duration.ofMillis(300));
    factory.setReadTimeout(Duration.ofMillis(1200));
    return RestClient.builder().requestFactory(factory)
        .baseUrl(bankBaseUrl).build();
}
// Use request-level deadlines for multi-hop calls where supported.
`]],interview:'I assign a latency budget across dependencies and configure connect/read timeouts. A timeout means the caller stopped waiting, not necessarily that the remote operation failed. For payments, reconcile the original reference before retry.',pitfall:'A future timeout alone may not cancel underlying I/O. Some HTTP timeout semantics are per phase rather than a full end-to-end deadline.',question:'A payment HTTP call times out. Did the bank necessarily reject the payment?',options:['Yes','No, the successful result may have been lost','Yes, in every Java framework'],correct:1,why:'A timeout is uncertainty, not proof of remote failure.'
}),
lab({
id:'retry',group:R,title:'Retry with backoff & idempotency',tags:['Transient failure','Retry storm'],description:'Several temporary failures occur before a remote service recovers. Apply bounded retry only when safe.',nodes:['Order request','Retry policy','Remote API'],params:[pc('failures','Transient failures before recovery',[1,2,5],2),pc('max','Maximum attempts',[2,3,4],3)],failure:'Immediate unbounded retry can amplify an outage and exceed a user’s request budget.',protection:'Retry eligible transient failures with a bounded attempt count, exponential backoff and jitter, within a deadline. Reuse the idempotency key for repeatable side effects.',
run(mode,{failures:n,max:k}){let attempts=mode==='safe'?Math.min(k,n+1):n+1;let total=mode==='safe'?100*(2**(attempts-1)-1):0;let ok=attempts>n;return [f('Initial call','Dependency fails '+n+' times before it recovers.',{'Transient failures':n,'Attempt cap':mode==='safe'?k:'None','Attempts':0}),f('Retry decision',mode==='safe'?'Use base 100 ms exponential backoff (jitter omitted in simulation).':'Retry immediately after every failure.',{'Attempts':attempts,'Backoff total (ms)':total,'Idempotency key':mode==='safe'?'Reused':'Not assured'},'warn'),(mode==='safe'?good:bad)('Retry sequence finishes',ok?'A later attempt completes.':'Attempt cap reached; report controlled failure.',{'Attempts':attempts,'Successful':ok?'Yes':'No','Backoff total (ms)':total,'Policy':mode==='safe'?'Bounded':'Unbounded'})]},
code:[['Resilience4j retry settings',`resilience4j:
  retry:
    instances:
      bankLookup:
        maxAttempts: 3
        waitDuration: 100ms
        enableExponentialBackoff: true
        exponentialBackoffMultiplier: 2
# Configure eligible exception/result predicates and jitter.
`,'YAML'],['Retry safe lookup, not every writes',`@Retry(name = "bankLookup")
public BankStatus lookup(String originalReference) {
    return bankClient.status(originalReference);
}`]],interview:'Retries are appropriate for transient faults, not validation or business rejection. Bound attempts, use exponential backoff with jitter, budget total time and reuse stable idempotency keys for repeatable side effects.',pitfall:'Retries across multiple layers multiply. Circuit breakers and rate limiting address different problems; do not retry all exceptions automatically.',question:'If an API returns insufficient funds, should it be blindly retried?',options:['Yes','No, it is a business error','Only infinitely'],correct:1,why:'Retry transient faults; business rejections need a changed input or state.'
}),
lab({
id:'bulkhead',group:R,title:'Bulkhead isolation',tags:['Resilience4j','Separate pools'],description:'A slow reporting endpoint occupies shared worker capacity and prevents fast payment requests.',nodes:['Reports + payments','Service resources','Slow / fast dependencies'],params:[pc('slow','Slow report tasks',[10,30,100],30),pc('pool','Total worker slots',[10,20,40],20)],failure:'Sharing every worker/permit allows one slow dependency to consume all capacity.',protection:'Reserve bounded independent capacity for critical and noncritical operations so reporting cannot monopolize payment workers.',
run(mode,{slow:n,pool:c}){let reportCap=mode==='safe'?Math.floor(c/2):c,busy=Math.min(n,reportCap),free=c-busy,fast=Math.min(5,free);return [f('Report workload floods service','There are '+n+' slow reports and 5 fast payment requests.',{'Total slots':c,'Slow requests':n,'Fast requests':5}),f('Reports acquire capacity',mode==='safe'?'Reporting is limited to '+reportCap+' slots. Remaining capacity is separate.':'Reports use the common pool first.',{'Report slots used':busy,'Remaining slots':free,'Report backlog':n-busy},'warn'),(mode==='safe'?good:bad)('Fast requests admitted','Fast work uses available capacity.',{'Payments admitted':fast,'Payments waiting':5-fast,'Report busy':busy})]},
code:[['Separate concurrency limits',`resilience4j:
  bulkhead:
    instances:
      reports:
        maxConcurrentCalls: 10
        maxWaitDuration: 0ms
      payment:
        maxConcurrentCalls: 10
        maxWaitDuration: 0ms
`,'YAML'],['Apply distinct bulkheads',`@Bulkhead(name = "reports")
public Report buildReport(Query q) { return reports.generate(q); }

@Bulkhead(name = "payment")
public Receipt pay(Command c) { return payments.execute(c); }`]],interview:'A bulkhead isolates resource usage so failure or saturation in one workload does not take down unrelated operations. Use separate semaphores, pools or service capacity; reject or defer overflow deliberately.',pitfall:'A semaphore bulkhead does not create dedicated database connections or threads. Isolate all critical bottlenecks that matter.',question:'How does a bulkhead differ from a circuit breaker?',options:['Bulkhead limits concurrent resource usage; breaker stops calls based on failure','Bulkhead validates JWT','They are identical'],correct:0,why:'Isolation protects capacity while a breaker reacts to dependency health.'
}),
lab({
id:'load-balance',group:R,title:'Service discovery & load balancing',tags:['Healthy instances','Failover'],description:'One service instance fails while traffic continues. Route to healthy instances instead of a hard-coded host.',nodes:['API client','Service discovery / LB','Service instances'],params:[pc('requests','Requests',[12,30,90],30),pc('instances','Instances',[2,3,5],3)],failure:'Hard-coded addresses or stale routing continue sending traffic to the failed instance.',protection:'Use service discovery plus health-aware load balancing, with connection timeouts and appropriate retries for safe operations.',
run(mode,{requests:n,instances:k}){let failed=mode==='safe'?0:Math.ceil(n/k);return [f('Instances registered',k+' instances serve traffic; one fails.',{'Instances':k,'Healthy':k-1,'Requests':n}),f('Routing table',mode==='safe'?'Health discovery has detected and removed unhealthy instance.':'Round-robin still includes failed instance.',{'Routing targets':mode==='safe'?k-1:k,'Unhealthy targets':mode==='safe'?0:1}), (mode==='safe'?good:bad)('Requests dispatched','Modeled even distribution; real discovery has detection delays.',{'Success':n-failed,'Failed':failed,'Targets':mode==='safe'?k-1:k})]},
code:[['Service-name based request',`@Bean @LoadBalanced
RestClient.Builder restClientBuilder() { return RestClient.builder(); }

public Inventory get(long id) {
    return builder.build().get()
        .uri("http://inventory-service/items/{id}", id)
        .retrieve().body(Inventory.class);
}
// Configure discovery and health-aware load balancing.
`]],interview:'Service discovery maps logical service names to instances; load balancing chooses a healthy instance per call. I design for detection delays, timeouts and safe retries. External ingress LB and internal client-side LB solve related but distinct routing problems.',pitfall:'Health checks are not instantaneous. If an instance processes a request before disappearing, retrying writes can duplicate effects without idempotency.',question:'Why use a service name instead of hard-coding an instance host?',options:['Instances can change without changing callers','It removes network latency entirely','It makes every call successful'],correct:0,why:'Discovery allows dynamic routing as instances scale or fail.'
}),
lab({
id:'cache-stampede',group:R,title:'Cache stampede',tags:['TTL','Single flight','Redis'],description:'A popular cache key expires as many clients request it. Avoid hammering the database with identical reads.',nodes:['Concurrent clients','Cache layer','Database'],params:[pc('requests','Simultaneous cache misses',[10,100,500],100)],failure:'Without coordination, every cache miss triggers an identical database load.',protection:'Coalesce concurrent loads per key, use a short bounded lease or suitable single-flight cache, jitter TTLs, and handle stale data explicitly.',
run(mode,{requests:n}){return [f('Popular key expires','All '+n+' requests read the same missing cache key.',{'Requests':n,'Cache':'Miss','DB calls':0}),f('Concurrent loaders',mode==='safe'?'One loader claims the key; others wait or use a permitted stale value.':'Every caller sees a miss and queries the database.',{'Load owners':mode==='safe'?1:n,'Waiting':mode==='safe'?n-1:0,'DB calls':mode==='safe'?1:n},'warn'),(mode==='safe'?good:bad)('Cache refilled','All callers eventually receive the value in this idealized flow.',{'Served':n,'DB calls':mode==='safe'?1:n,'Avoided':mode==='safe'?n-1:0})]},
code:[['Within one application instance',`@Cacheable(cacheNames = "catalog", key = "#id", sync = true)
public ProductView get(long id) {
    return repository.findViewById(id).orElseThrow();
}
// Provider support varies. Local sync doesn't coordinate every JVM.
`],['Distributed mitigation outline',`// Shared cache miss:
// 1. Try a short token-owned lease; retry/wait with a deadline.
// 2. Winner re-checks the key, loads DB, writes cache + TTL jitter.
// 3. Release only if lease token still matches.
// 4. Stop waiting or serve explicitly allowed stale data.
`]],interview:'A stampede happens when many requests concurrently miss the same expired key. Coalesce loads, jitter expirations, and choose timeout or stale-while-revalidate policies. For multiple servers, coordination must extend beyond the local JVM.',pitfall:'A distributed lease is not a correctness guarantee for financial writes. Use cache only as acceleration, monitor misses, and avoid indefinitely waiting for a stalled loader.',question:'Why jitter cache TTLs?',options:['Make many unrelated keys less likely to expire together','Encrypt cache values','Eliminate all invalidation needs'],correct:0,why:'Distributing expiration reduces synchronized reload bursts.'
}),
lab({
id:'strangler',group:R,title:'Monolith to microservices · Strangler Fig',tags:['Migration','Routing','Architecture'],description:'Migrate a banking route from a legacy monolith gradually instead of switching all traffic in one release.',nodes:['Frontend clients','Gateway / routing','Legacy + new services'],params:[pc('traffic','New-service rollout (%)',[10,25,100],25),pc('requests','Requests',[100,1000,10000],1000)],failure:'A big-bang migration switches every caller at once and makes regressions harder to isolate or roll back.',protection:'Identify bounded capabilities, route a small slice to the new implementation, validate metrics and compatibility, and increase gradually; plan data ownership.',
run(mode,{traffic:t,requests:n}){const migrated=mode==='safe'?Math.round(n*t/100):n;return [f('Legacy system live','Existing clients use the monolith. New capability is ready for controlled rollout.',{'Requests':nfmt(n),'Legacy':nfmt(n),'New service':0}),f('Gateway changes routing',mode==='safe'?'Start with '+t+'% of eligible traffic.':'Switch all eligible traffic immediately.',{'New service':nfmt(migrated),'Legacy':nfmt(n-migrated),'Exposure':mode==='safe'?t+'%':'100%'},'warn'),(mode==='safe'?good:bad)('Observe regression impact','Assume the new service has a regression; modeled affected traffic is its routed share.',{'Affected':nfmt(migrated),'Unaffected':nfmt(n-migrated),'Rollback':mode==='safe'?'Route back':'Large blast radius'})]},
code:[['Route at the boundary (illustrative)',`// A gateway or feature flag selects a route for an eligible customer.
// Keep the assignment sticky and the old contract stable.
String target = rollout.enabledFor(customerId)
    ? "new-customer-service"
    : "legacy-customer-api";
return gatewayRouter.forward(target, request);
`]],interview:'I favour incremental migration with a strangler pattern: choose a bounded capability, put routing in front of old/new implementations, preserve contracts, measure results and expand gradually. Spring Boot can run either a monolith or microservice; independent deployment and scaling trade off with distributed complexity.',pitfall:'Avoid uncontrolled dual writes across old and new databases. Define ownership and migration consistency, and rehearse rollback. A route rollback alone cannot undo incompatible data changes.',question:'What does a strangler migration improve compared with a big-bang cutover?',options:['Incremental risk isolation and reversible routing','Eliminates all distributed complexity','Automatically splits every database correctly'],correct:0,why:'Incremental slices reduce blast radius; data ownership still requires design.'
})
);
extended.push(
lab({
id:'outbox',group:K,title:'Transactional outbox',tags:['Dual-write problem','Durable events'],description:'Order commits to the database but the service crashes before publishing to Kafka.',nodes:['Order API','Orders + outbox DB','Kafka relay'],params:[pc('orders','Orders in batch',[1,10,100],10)],failure:'Writing the database and publishing to a broker as unrelated operations creates a crash window where committed records have no event.',protection:'Write the business record and an outbox event in the same DB transaction; relay pending events durably and make consumers idempotent.',
run(mode,{orders:n}){return [f('Create orders',n+' order records should produce matching events.',{'Orders':0,'Outbox':0,'Published':0}),f('Database transaction commits',mode==='safe'?'The same transaction commits orders and outbox rows.':'Orders commit; event publication comes later.',{'Orders':n,'Outbox':mode==='safe'?n:0,'Published':0}),warn('Process crashes before publish','The process restarts. Only durable state survives.',{'Orders':n,'Outbox':mode==='safe'?n:0,'Published':0}), (mode==='safe'?good:bad)('Recovery after restart',mode==='safe'?'Relay discovers pending outbox events and publishes them.':'No durable event source remains, so downstream misses updates.',{'Orders':n,'Published':mode==='safe'?n:0,'Missing events':mode==='safe'?0:n})]},
code:[['Business transaction',`@Transactional
public Order create(CreateOrder cmd) {
    Order order = orders.save(Order.from(cmd));
    outbox.save(OutboxEvent.orderCreated(order));
    return order;
}
`],['Outbox table',`CREATE TABLE outbox_event (
  id uuid PRIMARY KEY, aggregate_id bigint NOT NULL,
  event_type text NOT NULL, payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
-- Relay claims batches and marks published after broker confirmation.
-- If publish succeeds but marking fails, consumer dedup handles redelivery.`,'SQL']],interview:'The transactional outbox closes the DB/broker dual-write gap by committing business data and event intent together. A polling relay or CDC publishes events afterward. Delivery can be at-least-once, so consumers deduplicate.',pitfall:'Do not assume broker publication and outbox acknowledgment are atomic. Use stable event IDs, bounded retries, metrics and retention.',question:'What happens if the application crashes after the DB commit but before broker publish?',options:['Outbox rows survive and relay can publish later','Spring automatically rolls back after commit','Kafka deduces missing orders without an event'],correct:0,why:'Durable event intent survives the crash.'
}),
lab({
id:'saga',group:K,title:'Saga compensation',tags:['Distributed transaction','Orchestration'],description:'Order creation reserves inventory, but payment fails. Coordinate compensating actions across service-owned databases.',nodes:['Order orchestrator','Inventory service','Payment service'],params:[pc('qty','Items reserved',[1,3,5],3)],failure:'A local transaction cannot roll back already committed inventory in another service when payment fails.',protection:'Persist saga state, execute idempotent steps and compensations, and retry compensation failures until reconciled.',
run(mode,{qty:q}){return [f('Order submitted','Initial stock 10, order requests '+q+' items.',{'Stock':10,'Order':'PENDING','Payment':'Pending'}),f('Inventory reservation commits','Inventory service reserves '+q+' items in its own database.',{'Stock':10-q,'Order':'RESERVED','Payment':'Pending'}),warn('Payment rejected','Payment cannot complete, but inventory committed independently.',{'Stock':10-q,'Order':'RESERVED','Payment':'Rejected'}),(mode==='safe'?good:bad)('Handle failure',mode==='safe'?'Saga schedules idempotent inventory release and marks order failed after confirmation.':'No compensation; reserved stock remains unavailable.',{'Stock':mode==='safe'?10:10-q,'Order':mode==='safe'?'FAILED':'Stuck','Released':mode==='safe'?q:0})]},
code:[['Persist saga steps',`public void onPaymentRejected(PaymentRejected event) {
    sagaService.markCompensatingAndEnqueueRelease(event.orderId());
}
@Transactional
public void markCompensatingAndEnqueueRelease(long orderId) {
    Saga saga = sagas.findForUpdate(orderId).orElseThrow();
    if (saga.isTerminal()) return;
    saga.startCompensation();
    outbox.save(ReleaseInventory.forOrder(orderId));
}
// Inventory release is idempotent; completion event finalizes saga.`]],interview:'A saga coordinates local transactions across services rather than pretending they share a distributed ACID transaction. Each committed step has a compensating action or reconciliation path. Persist state, use outbox events and idempotent commands, and observe retries.',pitfall:'Compensation is a new business operation, not time travel. It can fail and may not be possible for every effect. Design terminal and manual-review states.',question:'When payment fails after inventory commits, what restores available stock?',options:['Rollback in payment service alone','A compensating inventory release','A frontend refresh'],correct:1,why:'Each service owns its own transaction, so compensation explicitly changes prior effects.'
}),
lab({
id:'partition-order',group:K,title:'Kafka partition ordering',tags:['Event key','Consumer groups'],description:'Order events for the same order are split between partitions and consumed out of order.',nodes:['Order event producer','Kafka partitions','Order projection'],params:[pc('events','Events for one order',[2,3,5],3)],failure:'Without a stable key, same-aggregate events may land on different partitions. Kafka only guarantees ordering within a partition.',protection:'Use the stable aggregate ID as key and process partition order. Add event version checking for duplicate or stale events.',
run(mode,{events:n}){return [f('Generate aggregate events','Order 101 produces versions 1 through '+n+'.',{'Events':n,'Key':mode==='safe'?'order-101':'None','Last applied':0}),f('Events dispatched',mode==='safe'?'Same key routes events to one partition.':'Illustrative parallel consumption across partitions delivers newest first.',{'Partitions used':mode==='safe'?1:2,'First delivered':mode==='safe'?1:n,'Last delivered':mode==='safe'?n:1},'warn'),(mode==='safe'?good:bad)('Projection applied','A naive projection applies the most recently received version.',{'Expected version':n,'Final version':mode==='safe'?n:1,'Ordering':mode==='safe'?'Preserved':'Wrong'})]},
code:[['Key the event by aggregate',`kafkaTemplate.send("order-events",
    String.valueOf(event.orderId()), event);
`],['Consumer version guard',`@Transactional
public void project(OrderEvent event) {
    OrderProjection p = projections.findForUpdate(event.orderId()).orElseThrow();
    if (event.version() <= p.getVersion()) return;
    if (event.version() != p.getVersion()+1) throw new EventGapException();
    p.apply(event);
}`]],interview:'Kafka orders records within a partition, not globally. A stable aggregate key puts related events together. Consumers can still receive duplicates or encounter gaps, so model versions and retries.',pitfall:'Partition-count changes can alter key mapping. Parallel async processing within a consumer can reorder effects. Avoid assuming a global Kafka order.',question:'Where does Kafka guarantee record order?',options:['Across all topics globally','Within one partition','Between every consumer group'],correct:1,why:'Order is partition-scoped.'
}),
lab({
id:'dlq',group:K,title:'Poison message & dead letter queue',tags:['Consumer retry','DLT'],description:'An invalid message repeatedly fails and blocks a partition. Preserve the failed event without endless retry.',nodes:['Kafka partition','Consumer','Retry / dead letter topic'],params:[pc('retry','Allowed retries',[1,3,5],3),pc('behind','Valid messages behind it',[10,100,500],100)],failure:'Retrying a permanent error forever can block useful messages behind the poison event.',protection:'Classify nonretryable errors, use bounded retry for transient failures, send unresolved events to a durable dead letter topic and operate a review/replay process.',
run(mode,{retry:r,behind:n}){return [f('Poison message received','Invalid or incompatible payload precedes '+n+' valid records.',{'Poison':1,'Valid behind':n,'Processed':0}),warn('Consumer handler fails',mode==='safe'?'A bounded error handler retries only eligible exceptions.':'The same message is retried repeatedly without a stop condition.',{'Attempts':mode==='safe'?r+1:'Unbounded','DLT':0,'Valid processed':0}), (mode==='safe'?good:bad)('Recover the partition',mode==='safe'?'Publish the failed record to a DLT; acknowledge only after confirmed recovery, then process later records.':'Partition remains blocked.',{'Dead letters':mode==='safe'?1:0,'Valid processed':mode==='safe'?n:0,'Backlog':mode==='safe'?0:n})]},
code:[['Spring Kafka error handler',`@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object,Object> template) {
    DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(template);
    DefaultErrorHandler h = new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3L));
    h.addNotRetryableExceptions(InvalidEventException.class);
    return h;
}
// Configure DLT, failure handling and replay with original key/event ID.
`]],interview:'I distinguish transient faults from permanent payload/schema errors. Bound retries, send exhausted records to a DLT with diagnostic metadata, alert and allow intentional replay after the underlying issue is fixed.',pitfall:'DLT does not solve missing business outcomes. If event order is critical, advancing after a poison record may require blocking or compensating that aggregate. Monitor successful DLT publishing.',question:'What is the purpose of a dead letter topic?',options:['Delete failed events silently','Preserve failed events for diagnosis/replay','Guarantee all messages are processed successfully'],correct:1,why:'A durable DLT preserves failure evidence and supports recovery.'
}),
lab({
id:'consumer-lag',group:K,title:'Kafka consumer lag & scaling',tags:['Partitions','Consumer groups','Throughput'],description:'An incoming event rate exceeds the consumer group’s processing capacity. Model the backlog over time.',nodes:['Event producers','Kafka partitions','Consumer group'],params:[pc('rate','Events/second',[100,500,1000],500),pc('partitions','Partitions',[3,6,12],6)],failure:'A single consumer may have insufficient throughput. Backlog increases while production rate exceeds consumption.',protection:'Scale consumers up to partition parallelism, tune processing throughput and monitor lag; apply backpressure where appropriate.',
run(mode,{rate:r,partitions:p}){const consumers=mode==='safe'?Math.min(p,Math.ceil(r/100)):1,capacity=consumers*100,lag=Math.max(0,r-capacity)*60;return [f('Events enter topic','Producers send '+r+' events/s for a modeled 60-second interval.',{'Rate/s':r,'Partitions':p,'Lag':0}),f('Consumer group processes','Assume each consumer can process 100 events/s.',{'Consumers':consumers,'Capacity/s':capacity,'Rate/s':r},'warn'),(lag===0?good:bad)('Lag after one minute','Growth is max(0, produce rate − processing capacity) × 60.',{'Lag':nfmt(lag),'Processed':nfmt(Math.min(r,capacity)*60),'Idle partitions':Math.max(0,p-consumers)})]},
code:[['Consumer concurrency',`spring:
  kafka:
    listener:
      concurrency: 6
# One partition is consumed by at most one active consumer
# in the same group; additional consumers may be idle.
`,'YAML']],interview:'Lag is the gap between produced and consumed offsets. Compare arrival and processing rates, observe bottlenecks, and scale consumers up to available partitions. Tune batch size and downstream capacity, not just consumer count.',pitfall:'Scaling consumer count past partition count cannot create additional partition parallelism. More consumers can overload the DB; measure end-to-end throughput.',question:'A topic has 6 partitions and one consumer group has 10 consumers. At most how many actively own partitions?',options:['10','6','16'],correct:1,why:'In one group, each partition is assigned to at most one consumer at once.'
})
);
extended.push(
lab({
id:'jwt',group:U,title:'JWT validation · signature & claims',tags:['Spring Security','401','Resource server'],difficulty:'Foundation',description:'A request arrives with a valid, expired or incorrectly signed access token. Validate authenticity before authorizing it.',nodes:['API client','Security filter chain','Protected controller'],params:[pc('token','Token provided',['Valid','Expired','Invalid signature','Wrong audience'],'Expired')],failure:'Decoding a JWT is not validation. Trusting its readable claims can allow invalid tokens into protected endpoints.',protection:'Use a configured resource server to verify signature, issuer, audience and expiry before authorization.',
run(mode,{token}){let pass=mode==='unsafe'||token==='Valid';return [f('Bearer token arrives','Token condition: '+token+'.',{'Token':token,'HTTP':'Pending','Controller calls':0}),f('Authentication filter',mode==='safe'?'Verify token signature and required claims.':'Decode claims without verification.',{'Verification':mode==='safe'?'Enabled':'Missing','Token':token,'Authenticated':pass?'Yes':'No'}), (pass&&token!=='Valid'?bad:good)('Access decision',pass?'Request reaches the endpoint.':'Invalid token receives 401; controller is not invoked.',{'HTTP':pass?200:401,'Controller calls':pass?1:0,'Invalid accepted':pass&&token!=='Valid'?'Yes':'No'},pass?[1,2]:[0,1])]},
code:[['Resource-server security',`@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(a -> a
        .requestMatchers("/health").permitAll()
        .anyRequest().authenticated())
        .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
        .build();
}
`],['Configure trusted issuer/audience',`spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://identity.example.com
          audiences: https://payments.example.com
`,'YAML']],interview:'JWT is a token format, not authentication by itself. A resource server checks signature, trusted issuer, expected audience and expiration, then derives authorities. Invalid or missing credentials normally get 401.',pitfall:'JWT payload is readable; never put secrets there. Use appropriate algorithms and trusted key selection. CSRF and session choices depend on how credentials are transported.',question:'Does base64-decoding claims prove the token is valid?',options:['Yes','No, verify its signature and claims','Yes if it includes user ID'],correct:1,why:'Claims can be manipulated unless authenticity and validity are checked.'
}),
lab({
id:'oauth-pkce',group:U,title:'OAuth 2.0 · authorization code PKCE',tags:['OIDC','Mobile clients','Code exchange'],description:'A native client receives an authorization code and exchanges it for access. Observe the extra verifier binding.',nodes:['Mobile app','Authorization server','Resource API'],params:[pc('verifier','Code exchange',['Correct verifier','Wrong verifier'],'Wrong verifier')],failure:'A public client without PKCE lacks proof that the party redeeming a code is the one that started the flow.',protection:'Generate a high-entropy verifier, send its S256 challenge at authorization, exchange the code with the original verifier, and validate state/issuer as applicable.',
run(mode,{verifier}){let pass=mode==='unsafe'||verifier==='Correct verifier';return [f('Start authorization','User signs in with the authorization server; app requests scopes.',{'Flow':'Auth code','PKCE':mode==='safe'?'S256':'Absent','Access token':'None'}),f('Exchange code',mode==='safe'?'Authorization server verifies the code verifier against the recorded challenge.':'Code lacks the extra verifier binding in this illustrative flow.',{'Verifier':verifier,'Binding':mode==='safe'?'Checked':'Missing','Exchange':pass?'Accepted':'Rejected'}),(pass&&verifier!=='Correct verifier'?bad:good)('Token result',pass?'Access token is issued for authorized scopes.':'Mismatched verifier prevents token exchange.',{'Access token':pass?'Issued':'None','HTTP':pass?200:400,'PKCE':mode==='safe'?'Enabled':'Absent'})]},
code:[['Conceptual OAuth authorization request',`GET /authorize?response_type=code
  &client_id=mobile-app
  &redirect_uri=app.example:/callback
  &scope=openid%20payments.read
  &state=<random-state>
  &code_challenge=<S256-challenge>
  &code_challenge_method=S256
`,'HTTP'],['Exchange & API use',`POST /token
grant_type=authorization_code
code=<returned-code>
client_id=mobile-app
redirect_uri=app.example:/callback
code_verifier=<original-verifier>

GET /payments
Authorization: Bearer <access-token>
`,'HTTP']],interview:'OAuth 2.0 is an authorization framework, OIDC adds authentication, and JWT is one possible token format. Native public clients use authorization code with PKCE; the verifier proves the token exchange belongs to the initiation of that authorization flow.',pitfall:'Use established OAuth client SDKs, exact redirect URIs and state validation. ID tokens identify the user to the client, while access tokens are for APIs.',question:'Which token should be sent as a bearer credential to a payments resource API?',options:['ID token','Access token with correct scope and audience','Authorization code directly'],correct:1,why:'Access tokens are intended for protected APIs.'
}),
lab({
id:'object-auth',group:U,title:'Object-level authorization · BOLA',tags:['RBAC','Ownership','403'],description:'An authenticated customer requests a loan belonging to a different user. Authentication alone is not enough.',nodes:['Authenticated user','Loan authorization','Loans DB'],params:[pc('owner','Requested loan belongs to',['Caller','Another customer'],'Another customer')],failure:'A valid token alone does not establish the caller may access a particular resource.',protection:'Enforce ownership or explicit authorization at the service/data access boundary; never trust client-supplied owner IDs.',
run(mode,{owner}){let pass=mode==='unsafe'||owner==='Caller';return [f('Authenticated request','Caller has a valid token and requests loan #101.',{'Identity':'Authenticated','Owner':owner,'HTTP':'Pending'}),f('Load requested loan',mode==='safe'?'Find resource by ID and verified principal/authorized scope.':'Fetch by ID only; no resource check.',{'Ownership check':mode==='safe'?'Enabled':'Skipped','Owner':owner,'Allowed':pass?'Yes':'No'}),(pass&&owner!=='Caller'?bad:good)('Return or deny',pass?'Loan details returned.':'Resource is denied (404 or 403 according to API policy).',{'HTTP':pass?200:404,'Other user data':pass&&owner!=='Caller'?'Exposed':'Not exposed','Authorized':pass?'Yes':'No'},pass?[1,2]:[0,1])]},
code:[['Scope + owner enforcement',`@PreAuthorize("hasAuthority('SCOPE_loans.read')")
public LoanView loan(long id, String authenticatedSubject) {
    return loans.findViewByIdAndOwner(id, authenticatedSubject)
        .orElseThrow(LoanNotFoundException::new);
}
// Get subject from trusted authentication, not a request-body user ID.
`]],interview:'Authentication establishes who the caller is; authorization determines what they may do. Roles and scopes are only part of authorization. Resource ownership checks are essential to stop object-level access across customers.',pitfall:'For multi-tenant systems include tenant constraints and test cross-tenant reads/updates. Do not expose existence when policy requires indistinguishable responses.',question:'A customer has a valid JWT and loans.read scope. Can they read every customer’s loan?',options:['Yes','No, service must check ownership or explicit grants','Only if using HTTPS'],correct:1,why:'Valid credentials do not grant access to unrelated objects.'
}),
lab({
id:'passwords',group:U,title:'Password storage & authentication',tags:['BCrypt','Hashing','Rate limits'],difficulty:'Foundation',description:'Store credentials without keeping plaintext or reversible secrets. Compare unsafe storage with adaptive password hashing.',nodes:['Login / registration','Password encoder','Users database'],params:[pc('accounts','Registered accounts',[10,100,1000],100)],failure:'Storing plaintext passwords means a database leak immediately exposes all credentials.',protection:'Use a salted adaptive password hash, compare with PasswordEncoder.matches, limit brute-force attempts, and never log passwords.',
run(mode,{accounts:n}){return [f('Register users',n+' fictional accounts submit passwords over TLS.',{'Accounts':n,'Storage':'Pending','Plaintext rows':0}),f('Persist credential',mode==='safe'?'Encoder produces independently salted adaptive hashes.':'Store the submitted string directly.',{'Accounts':n,'Storage':mode==='safe'?'Adaptive hash':'Plaintext','Plaintext rows':mode==='safe'?0:n}), (mode==='safe'?good:bad)('Database exposure scenario','Hashing mitigates exposure but does not make weak passwords safe from offline guessing.',{'Plaintext rows':mode==='safe'?0:n,'Hashes':mode==='safe'?n:0,'Risk':mode==='safe'?'Offline guessing':'Immediate disclosure'})]},
code:[['Spring Security PasswordEncoder',`@Bean
PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
}
@Transactional
public User register(RegisterCommand cmd) {
    User user = new User(cmd.email(), encoder.encode(cmd.password()));
    return users.save(user);
}
public boolean verify(String supplied, User user) {
    return encoder.matches(supplied, user.getPasswordHash());
}`]],interview:'Password hashing is one-way, salted and intentionally expensive, unlike encryption. Use a widely supported adaptive encoder, store only the hash, verify with matches, and protect authentication endpoints from abuse.',pitfall:'Use TLS, unique salt via the encoder, strong password policies as appropriate, MFA, rate limiting, and no secrets in logs.',question:'Why not encrypt passwords and decrypt them during login?',options:['Passwords should be verified using one-way adaptive hashes','Encryption is always impossible','Passwords must be stored in request logs'],correct:0,why:'The application does not need to recover the original password.'
}),
lab({
id:'injection',group:U,title:'Safe SQL query parameter binding',tags:['Prepared statements','Input handling'],description:'User-supplied text contains SQL-like syntax. Preserve the boundary between the query and its data.',nodes:['Search input','Repository','SQL engine'],params:[pc('input','Search input kind',['Normal name','Text with quotes','SQL-like text'],'SQL-like text')],failure:'Concatenating untrusted text into SQL allows data to alter query structure or cause malformed SQL.',protection:'Bind values as SQL parameters or use safe repository methods. Allowlist dynamic identifiers such as sort fields.',
run(mode,{input}){const unsafe=mode==='unsafe'&&input!=='Normal name';return [f('Search request arrives','Input: '+input+'. Treat it as data regardless of its contents.',{'Input':input,'Binding':'Pending','Query structure':'Fixed'}),f('Construct query',mode==='safe'?'Repository binds the search value as a parameter.':'Repository concatenates user text into a SQL string.',{'Binding':mode==='safe'?'Prepared':'Concatenated','Input':input,'Boundary':mode==='safe'?'Preserved':'At risk'}),(unsafe?bad:good)('Database interprets query',mode==='safe'?'The input is interpreted as a value, not query syntax.':unsafe?'Unsafe construction may break or change the query.':'Normal input appears to work but the design is still unsafe.',{'Query structure':unsafe?'At risk':'Unchanged','Parameter bound':mode==='safe'?'Yes':'No','Result':'Search'})]},
code:[['Parameterized repository query',`@Query("select c from Customer c where c.name = :name")
List<Customer> findByName(@Param("name") String name);
`],['JDBC binding',`String sql = "select id, name from customer where name = ?";
try (PreparedStatement ps = connection.prepareStatement(sql)) {
    ps.setString(1, searchName);
    try (ResultSet rs = ps.executeQuery()) { /* map rows */ }
}`]],interview:'Prepared statements separate executable SQL structure from user values. Bind parameters instead of string-concatenating input; allowlist dynamic column names and order directions, which are not ordinary bound parameters.',pitfall:'ORM frameworks do not automatically protect manually concatenated JPQL or native SQL. Use least privilege and avoid exposing database errors.',question:'What makes a bound SQL parameter safer?',options:['It separates the value from executable query syntax','It increases every user’s permission','It removes the need for authentication'],correct:0,why:'Parameter binding preserves the code/data boundary.'
})
);
extended.push(
lab({
id:'tracing',group:O,title:'Distributed tracing · find the slow hop',tags:['Micrometer','Trace ID','Spans'],description:'A request passes through gateway, orders and inventory. Identify the dependency that dominates latency.',nodes:['API gateway','Order service','Inventory service'],params:[pc('slow','Inventory latency (ms)',[100,1000,5000],5000)],failure:'Uncorrelated per-service logs make it difficult to identify one request across multiple services.',protection:'Propagate trace context and collect spans; use the critical path, metrics and logs to diagnose latency.',
run(mode,{slow:s}){const total=s+150;return [f('Request enters gateway','Gateway overhead 50ms; order service overhead 100ms; inventory latency varies.',{'Gateway (ms)':50,'Order (ms)':100,'Inventory (ms)':'Pending'}),f('Request completes','Sequential model gives end-to-end '+total+' ms.',{'Total (ms)':total,'Trace context':mode==='safe'?'Propagated':'Missing','Spans':mode==='safe'?3:0},'warn'),(mode==='safe'?good:bad)('Investigate incident',mode==='safe'?'Trace identifies server-to-server critical path and slowest hop.':'Uncorrelated logs require manual guesswork; one request is not linkable.',{'Gateway (ms)':mode==='safe'?50:'Unknown','Order (ms)':mode==='safe'?100:'Unknown','Inventory (ms)':mode==='safe'?s:'Unknown','Total (ms)':total})]},
code:[['Actuator/tracing config (example)',`management:
  tracing:
    sampling:
      probability: 0.1
  endpoints:
    web:
      exposure:
        include: health,metrics
# Configure Micrometer Tracing bridge/exporter and a trace backend.
# Use auto-configured HTTP client builders to propagate context.
`,'YAML'],['Correlate application logs',`log.info("order_status_changed orderId={} status={}", orderId, status);
// Tracing integration can include traceId and spanId in logging context.
// Avoid logging tokens or private payment details.
`]],interview:'Use a correlation/trace ID across services, record spans for each dependency, and inspect the critical path. Metrics show whether the symptom is widespread; logs and traces help explain individual failures.',pitfall:'Nested spans overlap; do not sum every span blindly. Keep sampling and label cardinality controlled, and protect sensitive identifiers.',question:'A 10-service request is slow. What tells you which hop dominates elapsed time?',options:['A specific distributed trace and its spans','Number of Java classes','One isolated log line without context'],correct:0,why:'Tracing connects work across service boundaries and shows timing relationships.'
}),
lab({
id:'slo',group:O,title:'Latency percentiles & SLO',tags:['Metrics','p95','Alerting'],description:'A few requests are very slow while average latency remains misleadingly healthy. See tail latency.',nodes:['API traffic','Metrics collector','Alert / SLO'],params:[pc('slow','Slow requests of 100',[1,5,10],10),pc('ms','Slow latency (ms)',[1000,3000,10000],3000)],failure:'Average latency alone can hide a painful slow tail.',protection:'Measure histogram-based latency percentiles and SLO error budgets, alongside traffic, errors and saturation.',
run(mode,{slow:n,ms}){const arr=[...Array(100-n).fill(100),...Array(n).fill(ms)],avg=Math.round(arr.reduce((a,b)=>a+b,0)/100),p95=arr[94],p99=arr[98],goodCount=100-n;return [f('Collect 100 request times','Most requests take 100 ms; '+n+' slow requests take '+ms+' ms.',{'Requests':100,'Slow requests':n,'Average (ms)':avg}),f('Measure performance',mode==='safe'?'Inspect p95/p99 and proportion meeting 500ms objective.':'Dashboard shows only average latency.',{'Mean (ms)':avg,'p95 (ms)':mode==='safe'?p95:'Not shown','p99 (ms)':mode==='safe'?p99:'Not shown'},'warn'),(mode==='safe'?good:bad)('Assess objective','Modeled objective: 99% requests at or below 500 ms. Actual SLOs are measured over time windows.',{'Success within 500ms':mode==='safe'?goodCount+'%':'Unknown','99% objective':mode==='safe'?(goodCount>=99?'Met':'Breached'):'Unassessed','Average (ms)':avg})]},
code:[['Record endpoint latency metrics',`@Timed(value = "payment.processing", histogram = true)
public PaymentResult process(PaymentCommand cmd) {
    return paymentService.process(cmd);
}
// Configure a Micrometer registry, histogram buckets and alert rules.
`],['Prometheus percentile pattern',`histogram_quantile(0.95,
  sum by (le) (rate(http_server_requests_seconds_bucket[5m])))
`,'PromQL']],interview:'Mean latency hides tails; p95 is the 95th percentile, and an SLO expresses an objective over an observation window. Monitor request rate, errors, latency and resource saturation; alert on actionable error-budget burn.',pitfall:'Do not average service-level percentiles. Aggregate histograms correctly and avoid high-cardinality tags such as transaction IDs.',question:'Which metric better reveals a minority of slow requests?',options:['Tail latency percentiles and SLO compliance','Number of Git commits','Only average response bytes'],correct:0,why:'Percentiles and threshold compliance expose slow tails.'
}),
lab({
id:'health',group:O,title:'Readiness vs liveness probes',tags:['Spring Actuator','Kubernetes'],description:'A service starts slowly or loses access to a dependency. Stop sending traffic to an unready instance without restarting it needlessly.',nodes:['Load balancer','Kubernetes probes','Spring Boot instance'],params:[pc('requests','Requests during initialization',[20,100,500],100)],failure:'A simplistic health check treats a started process as traffic-ready or restarts a healthy process because a downstream dependency briefly fails.',protection:'Separate startup/readiness from liveness. Readiness controls traffic; liveness detects when the process needs restart.',
run(mode,{requests:n}){return [f('Pod starts','JVM is running but application is warming up.',{'Live':'Yes','Ready':'No','Requests':n}),f('Probe decision',mode==='safe'?'Readiness probe holds traffic until initialization completes. Liveness remains healthy.':'Process liveness alone is used as readiness.',{'Probe route':mode==='safe'?'Readiness':'Liveness only','Routed':mode==='safe'?0:n,'Ready':'No'},'warn'),(mode==='safe'?good:bad)('Handle incoming requests',mode==='safe'?'Traffic routes to existing healthy pods or waits at an appropriate layer.':'Unready pod receives requests and may fail them.',{'Routed to unready':mode==='safe'?0:n,'Liveness restart':'Not needed','Traffic policy':mode==='safe'?'Healthy only':'Unready accepted'})]},
code:[['Spring Boot health probes',`management:
  endpoint:
    health:
      probes:
        enabled: true
`,'YAML'],['Kubernetes probes',`startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  failureThreshold: 30
  periodSeconds: 10
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
`,'YAML']],interview:'Liveness answers whether the process should be restarted. Readiness answers whether it can serve traffic. Startup probes accommodate slow initialization. Configure dependency checks carefully so a common transient dependency outage does not restart every instance.',pitfall:'Do not expose detailed health data publicly. Readiness can remove all instances if overly dependent on shared services. Design graceful degradation and monitor probe failures.',question:'Which probe should remove an unhealthy/unready pod from request routing?',options:['Readiness','Liveness only','A SQL index'],correct:0,why:'Readiness controls whether an instance is part of service endpoints.'
}),
lab({
id:'shutdown',group:O,title:'Graceful shutdown & deployment',tags:['SIGTERM','In-flight requests'],description:'A running instance is terminated during an update while requests are still processing.',nodes:['Incoming traffic','App instance','In-flight operations'],params:[pc('inflight','In-flight requests',[5,20,100],20)],failure:'Abrupt termination kills in-flight operations and can cause uncertain outcomes or retries.',protection:'Remove instance from traffic, allow in-flight work to drain within a deadline, then terminate. Make retries idempotent and workers recoverable.',
run(mode,{inflight:n}){return [f('Deployment starts','Instance has '+n+' in-flight requests.',{'In flight':n,'Completed':0,'Aborted':0}),f('Shutdown begins',mode==='safe'?'Stop accepting new traffic and wait for active requests (within configured budget).':'Process exits immediately.',{'Accepting new':'No','Draining':mode==='safe'?'Yes':'No','In flight':mode==='safe'?n:0},'warn'),(mode==='safe'?good:bad)('Instance terminates',mode==='safe'?'Assume each active request finishes within the drain budget.':'In-flight requests are cut off; remote or DB effects may still need reconciliation.',{'Completed':mode==='safe'?n:0,'Aborted':mode==='safe'?0:n,'Remaining':0})]},
code:[['Spring graceful shutdown',`server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
# Orchestrator termination grace period must exceed drain allowance.
`,'YAML'],['Worker checkpointing',`// Stop consuming new messages before shutdown.
// Finish or abandon claimed work safely; acknowledge only after commit.
// Expired job leases or broker redeliveries enable recovery.
`]],interview:'For rolling restarts I remove the instance from routing, stop accepting new work, drain existing requests within a bounded grace period, and shut down. Idempotency and durable processing protect requests that cannot drain.',pitfall:'Routing changes propagate asynchronously. Long-running jobs may outlast grace periods and need checkpointing or lease recovery. Test termination under load.',question:'Does graceful shutdown guarantee every arbitrarily long request finishes?',options:['No, drain is bounded','Yes, infinite wait','Only on Kubernetes'],correct:0,why:'A finite shutdown budget requires safe recovery for unfinished work.'
}),
lab({
id:'canary',group:O,title:'Canary rollout & rollback',tags:['CI/CD','Blast radius'],description:'A release contains a regression. Compare full deployment with a small canary cohort and health gates.',nodes:['User traffic','Deployment controller','Stable / candidate'],params:[pc('requests','Requests during observation',[100,1000,10000],1000),pc('share','Canary traffic (%)',[5,10,25],10)],failure:'Sending all traffic to an unproven version maximizes the incident’s blast radius.',protection:'Roll out a small cohort, compare relevant error/latency signals, roll back or stop promotion on regression, and use compatible schema changes.',
run(mode,{requests:n,share:p}){let exposed=mode==='safe'?Math.round(n*p/100):n;return [f('Candidate version ready','Stable version is healthy. Candidate has a modeled failure.',{'Requests':nfmt(n),'Candidate':0,'Stable':nfmt(n)}),f('Deploy traffic split',mode==='safe'?'Route '+p+'% to candidate and monitor.':'Route 100% to candidate.',{'Candidate':nfmt(exposed),'Stable':nfmt(n-exposed),'Exposure':mode==='safe'?p+'%':'100%'},'warn'),(mode==='safe'?good:bad)('Regression detected','Assume all candidate requests fail; rollback returns traffic to stable.',{'Failed before rollback':nfmt(exposed),'Unaffected':nfmt(n-exposed),'Gate':mode==='safe'?'Stop promotion':'Broad outage'})]},
code:[['Pipeline outline',`# Conceptual CI/CD sequence
- build-and-test
- integration-and-contract-tests
- deploy-canary
- compare-error-rate-and-latency
- promote-on-healthy-or-rollback
# Require backward-compatible database migrations.
`,'Text']],interview:'Canaries reduce risk by exposing a release to a small cohort first. Compare metrics with stable traffic, apply automated/manual gates, and roll back if error or latency regressions exceed thresholds.',pitfall:'A rollback cannot automatically undo irreversible migrations or external effects. Use expand/contract DB migrations and verify stable/candidate traffic mixes.',question:'Why release gradually?',options:['Reduce blast radius and verify production behavior','Avoid writing tests','Guarantee zero defects'],correct:0,why:'Small exposure allows a faster risk-controlled decision.'
}),
lab({
id:'secrets',group:O,title:'Secret management & log hygiene',tags:['Configuration','Redaction','12-factor'],description:'Application configuration and logs must not expose database credentials or tokens. Model shared-log leakage.',nodes:['App configuration','Service logger','Logs / repository'],params:[pc('events','Requests logged',[10,100,1000],100)],failure:'Hard-coded credentials and full request/header logging can reveal secrets in repos, build artifacts or logs.',protection:'Inject secrets using managed configuration, use least privilege and rotation, and log allowlisted diagnostic fields rather than credentials.',
run(mode,{events:n}){return [f('Service starts','Uses a fictional database credential and handles '+n+' authenticated requests.',{'Secrets in code':mode==='safe'?0:1,'Requests':n,'Sensitive log entries':0}),f('Diagnostic logging',mode==='safe'?'Log request correlation ID, status and latency.':'Full headers and config values are logged.',{'Logged requests':n,'Sensitive log entries':mode==='safe'?0:n,'Credential source':mode==='safe'?'Managed secret':'Hard-coded'},'warn'),(mode==='safe'?good:bad)('Logs are retained','Assume operations staff or a log processor can view them.',{'Secrets in repository':mode==='safe'?0:1,'Sensitive log entries':mode==='safe'?0:n,'Risk':mode==='safe'?'Reduced':'Exposure'})]},
code:[['Externalized config',`spring:
  datasource:
    url: \${DB_URL}
    username: \${DB_USER}
    password: \${DB_PASSWORD}
# Runtime secret injection; never commit the actual values.
`,'YAML'],['Safe structured log',`log.info("request_completed traceId={} status={} elapsedMs={}",
    traceId, status, elapsedMs);
// Never log Authorization/Cookie headers or full payment details.
`]],interview:'I separate configuration and secrets from code, inject credentials from a managed secret source, rotate and scope them, and redact or allowlist log fields. CI/CD credentials belong in secret stores, not variables committed to source.',pitfall:'Environment injection is not automatically secure against process access. Limit who can read logs/config, disable sensitive actuator exposure and rotate exposed credentials.',question:'Which fields should generally be excluded from ordinary application logs?',options:['Access tokens and passwords','HTTP status codes','Elapsed milliseconds'],correct:0,why:'Secrets in logs can be replayed or leaked.'
}),
lab({
id:'integration-test',group:O,title:'Concurrency integration testing',tags:['JUnit','Testcontainers','Real DB'],description:'A mocked repository test passes even though simultaneous real database writes violate the refund invariant.',nodes:['JUnit test','Concurrent service calls','PostgreSQL test DB'],params:[pc('requests','Concurrent refunds',[2,3,5],2),pc('refund','Refund amount',[200,400,500],400)],failure:'Mock verification alone cannot exercise unique constraints, row locks, transaction isolation or database races.',protection:'Use a real test database, synchronize concurrent calls to the Spring-managed service, assert committed invariants and verify failure/retry behavior.',
run(mode,{requests:n,refund:r}){const max=Math.floor(500/r),accepted=mode==='safe'?Math.min(n,max):n,total=500+accepted*r;return [f('Prepare test payment','Payment ₹1000, refunded ₹500. '+n+' calls each request '+rupees(r)+'.',{'Available':'₹500','Concurrent calls':n,'Refund':rupees(r)}),f('Exercise implementation',mode==='safe'?'Each task invokes the real Spring transaction with shared DB locks.':'A permissive mock or naive read-check-write allows all stale checks.',{'Accepted':accepted,'Rejected':n-accepted,'DB semantics':mode==='safe'?'Real engine':'Not exercised'},'warn'),(total<=1000?good:bad)('Assert persisted invariant','Expected total refunds ≤ ₹1000.',{'Refunded':rupees(total),'Invariant':total<=1000?'PASS':'FAIL','Accepted':accepted,'Rejected':n-accepted})]},
code:[['Integration test sketch',`@SpringBootTest
@Testcontainers
class RefundConcurrencyIT {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> postgres =
        new PostgreSQLContainer<>("postgres:16");
    @Autowired RefundService service;
    @Autowired RefundRepository refunds;

    @Test void neverRefundMoreThanPayment() throws Exception {
        long id = seedCommittedPaymentAndRefund();
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            Callable<Void> task = () -> {
                start.await();
                try { service.refund(id, 40_000); }
                catch (RefundLimitException expected) { /* valid rejection */ }
                return null;
            };
            Future<Void> a = pool.submit(task), b = pool.submit(task);
            start.countDown();
            a.get(10, TimeUnit.SECONDS); b.get(10, TimeUnit.SECONDS);
        }
        assertTrue(refunds.totalForPayment(id) <= 100_000);
    }
}
// Fixture commits before tasks start. Add precise acceptance assertions.
`]],interview:'Unit tests validate isolated logic; integration tests validate the actual database, transactions and framework behavior. I exercise concurrent operations on Spring beans and inspect persisted outcomes, not just mock method invocations.',pitfall:'Do not wrap the fixture/test in an uncommitted transaction invisible to worker threads. Use synchronization, timeouts and deterministic fixtures; repeat/adversarial interleavings where appropriate.',question:'Can Mockito alone prove that a database row lock actually serializes concurrent updates?',options:['No, test against the real database','Yes, always','Only if mocks use threads'],correct:0,why:'Mocks do not implement database transaction isolation or locking semantics.'
})
);
extended.push(
lab({
id:'comparator',group:S,title:'Comparator · deterministic business sorting',tags:['Comparator','Tie-breaker'],difficulty:'Foundation',description:'Two customers have equal loan priority. Without a deterministic tie-breaker, pagination or assignment order may vary.',nodes:['Loan records','Java sorting strategy','Ordered queue'],params:[pc('order','Input order',['B before A','A before B'],'B before A')],failure:'Sorting only by priority leaves equal-priority items in input order, which may vary across requests.',protection:'Use Comparator.comparing plus thenComparing and define stable sort/tie rules appropriate to the business.',
run(mode,{order}){let first=order==='B before A'?'B':'A';let sorted=mode==='safe'?'A, B, C':(first==='A'?'A, B, C':'B, A, C');return [f('Load three customers','A and B both priority 1; C priority 2. '+order+'.',{'A priority':1,'B priority':1,'C priority':2,'First input':first}),f('Apply comparator',mode==='safe'?'Sort by priority then creation ID. A has smaller ID.':'Sort by priority only. Equal keys compare as zero.',{'Primary key':'Priority','Tie-breaker':mode==='safe'?'ID':'Absent'}),good('Resulting order','A stable comparator produces a deterministic order for distinct IDs.',{'Order':sorted,'First assigned':sorted[0],'Deterministic tie':mode==='safe'?'Yes':'No'})]},
code:[['Custom ordering',`Comparator<Loan> ordering =
    Comparator.comparingInt(Loan::getPriority)
        .thenComparingLong(Loan::getId);
List<Loan> sorted = loans.stream().sorted(ordering).toList();
// Comparable defines natural order; Comparator defines external custom order.
`]],interview:'Comparator<T> defines how two values are ordered: negative, zero or positive. It lets me choose multiple business-specific orders without modifying the entity. thenComparing adds deterministic tie-breaking.',pitfall:'Comparator equality is not necessarily object equality; TreeSet/TreeMap treat compare()==0 as equivalent keys. Avoid subtraction overflow in numeric comparators.',question:'Why use thenComparing with a unique ID?',options:['Deterministic ordering of equal primary sort keys','It overrides all equals methods','It encrypts loan data'],correct:0,why:'The additional comparison resolves equal primary keys.'
}),
lab({
id:'http-methods',group:A,title:'HTTP method semantics & safe retries',tags:['GET','PUT','POST','Idempotency'],difficulty:'Foundation',description:'A client loses the response and resends a request. Differentiate resource replacement from non-idempotent creation.',nodes:['HTTP client','REST controller','Resource DB'],params:[pc('copies','Request copies',[2,3,5],3)],failure:'Treating repeat POST creates as inherently idempotent can create duplicate resources.',protection:'Use well-defined method semantics, a stable resource identity on PUT when appropriate, and an idempotency key for repeatable create commands.',
run(mode,{copies:n}){return [f('Initial request','Client submits one resource change, then loses its response.',{'Copies':n,'Resources':0,'HTTP':'Unknown'}),f('Client retries',mode==='safe'?'PUT /profiles/101 sets the same resource representation each time.':'POST /profiles creates a new resource each time with no key.',{'Copies':n,'Method':mode==='safe'?'PUT':'POST','Identity':mode==='safe'?'Stable':'Generated each time'}),(mode==='safe'?good:bad)('Requests complete','Repeated PUT with identical content leaves the same modeled resource state.',{'Resources':mode==='safe'?1:n,'Duplicate resources':mode==='safe'?0:n-1,'Method':mode==='safe'?'PUT':'POST'})]},
code:[['Explicit resource identity',`@PutMapping("/profiles/{id}")
ProfileView replace(@PathVariable long id, @Valid @RequestBody ProfileRequest dto) {
    return profiles.replace(id, dto);
}
@PostMapping("/profiles")
ResponseEntity<ProfileView> create(@RequestHeader("Idempotency-Key") String key,
        @Valid @RequestBody ProfileRequest dto) {
    return ResponseEntity.status(201).body(profiles.createOnce(key, dto));
}
`]],interview:'HTTP safe methods like GET do not intend state-changing operations. Idempotent methods such as PUT and DELETE intend the same resource effect when repeated. POST is not inherently idempotent but can be designed with a key.',pitfall:'Idempotency concerns intended effect, not identical status codes or side effects such as logs. PATCH can be idempotent depending on operations. Never misuse GET for business mutation.',question:'Is every POST request inherently idempotent?',options:['Yes','No, the API must design repeat-safe behavior','Only on localhost'],correct:1,why:'A repeated POST can create a new resource unless explicitly deduplicated.'
}),
lab({
id:'cors',group:U,title:'CORS preflight & allowed origins',tags:['Browser security','OPTIONS'],description:'A web app calls an API at a different origin. Configure CORS precisely instead of allowing arbitrary origins.',nodes:['Browser','Preflight / CORS filter','API'],params:[pc('origin','Request origin',['Trusted frontend','Unknown website'],'Unknown website')],failure:'An overly permissive CORS configuration allows arbitrary websites to read eligible cross-origin responses, weakening the intended browser boundary.',protection:'Allow specific trusted origins, methods and headers, and configure credentials only when needed. Authentication and authorization remain separate.',
run(mode,{origin}){const allowed=mode==='unsafe'||origin==='Trusted frontend';return [f('Cross-origin request','Browser wants to call API from '+origin+'. It uses a preflight in this example.',{'Origin':origin,'Preflight':'Pending','API calls':0}),f('OPTIONS evaluates CORS policy',mode==='safe'?'Origin must match the explicit allowlist.':'Any origin is allowed in this example.',{'Allowed':allowed?'Yes':'No','Policy':mode==='safe'?'Allowlist':'Overly broad','Origin':origin}), (allowed&&origin!=='Trusted frontend'?bad:good)('Browser result',allowed?'Browser can proceed under the CORS policy; authentication still applies.':'Browser blocks cross-origin access after the preflight fails.',{'Cross-origin access':allowed?'Permitted':'Blocked','Trusted origin':origin==='Trusted frontend'?'Yes':'No','Authentication':'Still required'},allowed?[1,2]:[0,1])]},
code:[['CORS policy example',`@Bean
CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration c = new CorsConfiguration();
    c.setAllowedOrigins(List.of("https://frontend.example.com"));
    c.setAllowedMethods(List.of("GET", "POST", "PUT"));
    c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", c);
    return source;
}
// Enable Spring Security cors() integration where appropriate.
`]],interview:'CORS is a browser-enforced cross-origin response policy, not an authentication mechanism. The browser may send an OPTIONS preflight before a cross-origin request. Allow known origins and required methods/headers.',pitfall:'Non-browser clients can ignore CORS. Do not use it as API authorization or assume it prevents every cross-site request. Credentialed CORS must not use a wildcard origin.',question:'Does CORS replace API authentication?',options:['Yes','No; it controls browser cross-origin access','Only in Spring Boot'],correct:1,why:'The backend must authenticate and authorize independently.'
}),
lab({
id:'csrf',group:U,title:'CSRF · cookie-authenticated actions',tags:['Spring Security','CSRF token'],description:'A cookie-authenticated browser attempts a state-changing request. Require a valid anti-CSRF token where cookies are automatically attached.',nodes:['Browser request','CSRF filter','State-changing API'],params:[pc('token','CSRF token',['Present and valid','Missing'],'Missing')],failure:'A cookie-authenticated unsafe endpoint without CSRF defenses can accept unintended browser requests when cookies are attached.',protection:'Use Spring Security CSRF protection, appropriate cookie attributes and explicit validation for state-changing cookie-authenticated requests.',
run(mode,{token}){const pass=mode==='unsafe'||token==='Present and valid';return [f('State-changing request','Browser carries a valid session cookie. CSRF token is '+token.toLowerCase()+'.',{'Session':'Authenticated','CSRF token':token,'State changed':'No'}),f('Security filters evaluate',mode==='safe'?'Verify anti-CSRF token before state change.':'CSRF checking is disabled despite cookie authentication.',{'CSRF check':mode==='safe'?'Enabled':'Off','Allowed':pass?'Yes':'No'}),(pass&&token==='Missing'?bad:good)('Mutation result',pass?'The state-changing operation proceeds.':'CSRF protection rejects the request before the operation.',{'HTTP':pass?200:403,'State changed':pass?'Yes':'No','Token':token},pass?[1,2]:[0,1])]},
code:[['Keep CSRF protection for cookie sessions',`@Bean
SecurityFilterChain browserSecurity(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(a -> a.anyRequest().authenticated())
        .csrf(Customizer.withDefaults())
        .formLogin(Customizer.withDefaults());
    return http.build();
}
// Serve the token to the legitimate frontend using the configured integration.
`]],interview:'CSRF exploits the browser automatically attaching credentials such as session cookies to an unintended state-changing request. A valid anti-CSRF token and suitable cookie policies protect the session flow. Bearer-only APIs may have different CSRF threat models.',pitfall:'Do not disable CSRF simply because an endpoint is REST; decide based on how credentials are sent. XSS is a separate threat.',question:'When is CSRF particularly relevant?',options:['Browser automatically attaches authentication cookies','A SQL index is missing','An interface has two implementations'],correct:0,why:'Automatic credentials can accompany an unintended cross-site request.'
}),
lab({
id:'db-shard',group:D,title:'Database sharding & hot partitions',tags:['Partition key','Skew','Scaling'],description:'Traffic from a dominant tenant overwhelms one shard even though total database capacity looks sufficient.',nodes:['Tenant traffic','Shard router','DB shards'],params:[pc('traffic','Total operations per second',[400,1000,2000],1000),pc('skew','Top tenant traffic (%)',[25,60,90],90)],failure:'An uneven shard key concentrates most operations on one shard, creating a hot partition.',protection:'Model distribution and access patterns, choose a better shard/virtual bucket strategy or isolate hot tenants; measure per-shard load.',
run(mode,{traffic:n,skew:s}){let hot=mode==='safe'?Math.ceil(n/4):Math.max(Math.ceil(n*s/100),Math.ceil(n/4));return [f('Traffic arrives','Four shards, tenant skew '+s+'%; total '+n+' operations/s.',{'Traffic/s':n,'Shards':4,'Top tenant':s+'%'}),f('Distribute keys',mode==='safe'?'Idealized more balanced distribution (not a universal guarantee).':'Tenant-based routing concentrates top-tenant traffic.',{'Busiest shard/s':hot,'Ideal per shard/s':Math.ceil(n/4),'Skew ratio':(hot/(n/4)).toFixed(1)+'×'},'warn'),(mode==='safe'?good:bad)('Capacity exposure','Assume each shard supports 500 operations/s.',{'Busiest shard/s':hot,'Per-shard capacity':500,'Overload':Math.max(0,hot-500)})]},
code:[['Shard routing illustration',`int shard = Math.floorMod(stableHash(distributionKey), shardCount);
// Evaluate key cardinality, skew, co-location and cross-shard queries.
// Avoid modulo rebalancing for live data without a migration plan.
`]],interview:'Sharding partitions data across database instances, but a poor key can create hotspots. Choose distribution using real workload, cardinality and locality, observe per-shard traffic and plan rebalancing and cross-shard operations.',pitfall:'A hash of tenant ID does not split one huge tenant. Salting/hot-tenant isolation has query and consistency tradeoffs. Sharding is usually not the first optimization.',question:'A shard receives 90% of all traffic. Why can aggregate capacity be misleading?',options:['The busiest shard can saturate while others are idle','Shards have infinite capacity','Every shard processes every request by definition'],correct:0,why:'Per-shard imbalance determines the bottleneck.'
}),
lab({
id:'migration',group:O,title:'Zero-downtime database migrations',tags:['Expand / contract','Rolling deploy'],description:'A schema change renames a column while old and new service instances coexist during rollout.',nodes:['Old + new app versions','Migration runner','Shared database'],params:[pc('old','Old instances still running',[1,3,5],3)],failure:'Dropping an old column in the first deployment breaks old code still serving traffic.',protection:'Expand schema additively, deploy compatible reads/writes, backfill and verify, migrate all consumers, then remove the old shape in a later release.',
run(mode,{old:n}){return [f('Current deployment','Old app reads customer_name. '+n+' old instances remain active.',{'Old instances':n,'Old column':'Present','New column':'Absent'}),f('Apply schema change',mode==='safe'?'Add display_name without dropping customer_name.':'Rename/drop customer_name immediately.',{'Old column':mode==='safe'?'Present':'Removed','New column':'Present','Old instances':n},'warn'),(mode==='safe'?good:bad)('Rolling deployment continues',mode==='safe'?'Both versions can operate during controlled migration. Backfill and contract after old writers are gone.':'Old app queries fail because the referenced column no longer exists.',{'Old instances broken':mode==='safe'?0:n,'Rollback compatibility':mode==='safe'?'Preserved':'Broken','Old column':mode==='safe'?'Retained':'Missing'})]},
code:[['Expand first',`ALTER TABLE customer ADD COLUMN display_name text;
-- Deploy compatible application version and backfill in bounded batches.
-- Verify all writers/readers and constraints; avoid long blocking locks.
-- Later, once consumers no longer need the old column:
-- ALTER TABLE customer DROP COLUMN customer_name;
`,'SQL']],interview:'Use expand/contract migration: add compatible schema first, migrate application behavior and data, validate, then remove old schema after old versions are retired. It keeps rolling deployments and rollback possible.',pitfall:'DDL locking, long backfills and dual-write consistency vary by database. Test migration duration and rollback paths. Do not drop columns before dependency verification.',question:'When is it safe to remove the old field in an expand/contract change?',options:['Before deploying the new code','After migrating and verifying all old consumers are retired','Whenever the new field has been created'],correct:1,why:'Compatibility matters until all readers and writers move.'
}),
lab({
id:'memory',group:O,title:'JVM heap growth & memory leaks',tags:['GC','Heap dump','Bounded cache'],description:'A service retains a large object for every request in an unbounded map. Compare bounded retention.',nodes:['Incoming requests','JVM cache / heap','GC / monitoring'],params:[pc('requests','Unique request keys',[1000,10000,100000],100000)],failure:'Unbounded retained objects remain reachable and cannot be collected, increasing heap pressure.',protection:'Use bounded TTL/size-based retention or avoid inappropriate long-lived references; diagnose with heap metrics, profiles and safe heap dumps.',
run(mode,{requests:n}){let kept=mode==='safe'?Math.min(n,1000):n;return [f('Traffic runs','Each unique cached value is modeled as 4 KiB.',{'Unique keys':nfmt(n),'Retained':0,'Model memory (MiB)':0}),f('Cache retains values',mode==='safe'?'Bounded cache retains at most 1,000 entries.':'Unbounded map holds references to every request value.',{'Retained':nfmt(kept),'Evictions':nfmt(n-kept),'Approx MiB':(kept*4/1024).toFixed(1)},'warn'),(mode==='safe'?good:bad)('GC runs','Reachable values cannot be reclaimed just because garbage collection runs.',{'Retained keys':nfmt(kept),'Modeled MiB':(kept*4/1024).toFixed(1),'Retention':mode==='safe'?'Bounded':'Unbounded'})]},
code:[['Bounded local cache (Caffeine example)',`Cache<String, ProductView> products = Caffeine.newBuilder()
    .maximumSize(1000)
    .expireAfterWrite(Duration.ofMinutes(5))
    .build();
// Cache only appropriate data; monitor hit rate, size and evictions.
`]],interview:'A JVM memory leak means unnecessary objects remain reachable. I correlate heap-after-GC, allocation rate, GC pauses and request load, then inspect a safe heap dump/class histogram and retaining paths. Use bounded caches and release long-lived references.',pitfall:'Heap dump may contain sensitive data; restrict access. More heap can delay symptoms, not fix retention. Actual object memory includes overhead beyond the model.',question:'Why does GC not free objects in an unbounded static map?',options:['They remain strongly reachable','GC can only free strings','Heap is always unlimited'],correct:0,why:'GC reclaims objects no longer reachable from roots.'
}),
lab({
id:'redis-outage',group:R,title:'Cache outage & degraded mode',tags:['Fallback','Capacity protection'],description:'The shared Redis cache has an outage. Preserve essential reads without overwhelming the database.',nodes:['API requests','Redis cache','Primary DB'],params:[pc('requests','Requests during outage',[100,500,1000],500),pc('dbcap','Safe DB capacity',[50,100,200],100)],failure:'Blindly falling back every cache request to the DB can shift the outage into a database overload.',protection:'Apply a bounded cache-failure fallback, limit DB demand, serve allowed stale data or fail fast, and monitor recovery.',
run(mode,{requests:n,dbcap:c}){let forwarded=mode==='safe'?Math.min(n,c):n;return [f('Redis unavailable','Cache reads fail; '+n+' requests need catalog data.',{'Requests':n,'Redis':'Unavailable','DB capacity':c}),warn('Fallback decision',mode==='safe'?'Admit at most '+c+' DB reads; other requests get controlled fallback/overload response.':'All '+n+' requests fall back to DB.',{'DB requests':forwarded,'Over capacity':Math.max(0,forwarded-c),'Deferred':n-forwarded}),(mode==='safe'?good:bad)('Protect the dependency','Model DB capacity cap, not a measured SLA.',{'DB demand':forwarded,'Excess demand':Math.max(0,forwarded-c),'Controlled overflow':n-forwarded})]},
code:[['Fallback with explicit capacity limit',`public ProductView get(long id) {
    try { return cache.getOrLoad(id); }
    catch (CacheUnavailableException e) {
        if (!dbReadPermits.tryAcquire()) throw new ServiceOverloadedException();
        try { return repository.findViewById(id).orElseThrow(); }
        finally { dbReadPermits.release(); }
    }
}
// Permit scope is per instance; align total capacity across replicas.
`]],interview:'A cache outage may cause a cache-miss storm. I set cache timeouts, protect the DB with bounded fallback and backpressure, serve stale values only where safe, and monitor degraded mode and recovery.',pitfall:'Do not use stale values for security-critical or balance-authoritative decisions. A local semaphore is not a global rate limiter.',question:'Why is unlimited database fallback risky during Redis failure?',options:['It can turn cache failure into DB saturation','Redis stores every password','Database connections are unlimited'],correct:0,why:'The DB may not be sized for all previously cached requests.'
}),
lab({
id:'contract-test',group:O,title:'Consumer contract testing',tags:['REST contracts','CI quality gate'],description:'A provider changes a response type consumed by several services. Detect incompatible changes before deployment.',nodes:['Provider change','CI contract verification','Consumer services'],params:[pc('consumers','Consumers using old contract',[1,3,10],3)],failure:'Provider unit tests can pass even when an API change breaks the consumers’ actual contract.',protection:'Run consumer-driven or shared contract verification in CI; preserve stable schemas or version breaking changes.',
run(mode,{consumers:n}){return [f('Provider code changes','A required numeric field becomes a string. '+n+' consumers rely on old type.',{'Consumers':n,'Old type':'Number','New type':'String'}),f('CI verification',mode==='safe'?'Verify provider against published consumer expectations.':'Run only provider internal unit tests.',{'Unit tests':'Pass','Contract checks':mode==='safe'?'Fail':'Absent','Deployment':mode==='safe'?'Blocked':'Allowed'},'warn'),(mode==='safe'?good:bad)('Release decision',mode==='safe'?'Fix or version the API before release.':'Consumer deserialization may fail at runtime.',{'Broken consumers':mode==='safe'?0:n,'Release':mode==='safe'?'Blocked':'Deployed','Contract':'Incompatible'})]},
code:[['MockMvc response contract check',`@Test
void amountRemainsNumeric() throws Exception {
    mvc.perform(get("/v1/payments/101"))
       .andExpect(status().isOk())
       .andExpect(jsonPath("$.amountPaise").isNumber());
}
// Publish and verify actual consumer expectations via a contract tool
// in provider CI, alongside integration and compatibility tests.
`]],interview:'Contract tests verify API behavior that consumers actually depend on, not only provider implementation. Run them in CI before deployment and version breaking changes. Use integration and end-to-end tests for other behavior.',pitfall:'Contract tests do not replace every integration test or prove performance. Avoid over-constraining irrelevant response fields.',question:'A provider passes all its internal tests, but a consumer cannot parse the response. Which test would catch this?',options:['Consumer/provider contract verification','GC tuning','A bigger thread pool'],correct:0,why:'Contract verification checks compatibility at the boundary.'
})
);
