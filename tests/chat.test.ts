import { afterEach, expect, it, vi } from 'vitest';
import { Session } from '../src/session';
import { createTransport } from '../src/transport';
import type { Row, Transport } from '../src/types';

const api = {mode:'api',baseUrl:'https://api.example.org/v1',model:'auto'} as const;
const row: Row = {role:'user',content:'Synthetic question'};
const data = (obj: unknown) => 'data: '+JSON.stringify(obj)+'\r\n\r\n';
const delta = (text:string) => data({choices:[{delta:{content:text}}]});
const usage = (n:number) => data({choices:[],usage:{prompt_tokens:14,completion_tokens:n}});
const done = 'data: [DONE]\r\n\r\n';
const response = (body:string|ReadableStream) => new Response(body,{headers:{'Content-Type':'text/event-stream; charset=utf-8'}});
const signal = () => new AbortController().signal;
const sink = () => {};
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('runs the offline default without fetching or asking for a token',async () => {
  vi.useFakeTimers();
  const request = vi.fn(), token = vi.fn();
  const emit = vi.fn();
  const reply = createTransport({getAccessToken:token},request)([row],signal(),emit);
  await vi.runAllTimersAsync();
  expect((await reply).usage).toEqual({});
  expect(emit).toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  expect(token).not.toHaveBeenCalled();
});

it.each(['https://api.example.org','https://api.example.org/v1/'])('normalizes %s and sends only chat fields',async baseUrl=>{
  const request = vi.fn(async (_url:RequestInfo|URL,_init?:RequestInit)=>response(delta('ok')+done));
  await createTransport({...api,baseUrl},request)([row],signal(),sink);
  expect(request).toHaveBeenCalledTimes(1);
  const [url,init] = request.mock.calls[0];
  expect(url).toBe('https://api.example.org/v1/chat/completions');
  expect(init).toMatchObject({method:'POST',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
  expect(new Headers(init?.headers).has('authorization')).toBe(false);
  expect(JSON.parse(String(init?.body))).toEqual({model:'auto',messages:[row],stream:true,stream_options:{include_usage:true}});
});
it.each(['','http://api.example.org','https://name@api.example.org','https://api.example.org/v1/other','https://api.example.org?anything=1'])('rejects invalid base URL %s', baseUrl=>{
  expect(()=>createTransport({...api,baseUrl})).toThrow();
});
it('requests an optional short-lived token for each call',async()=>{
  let n = 0;
  const run = createTransport({...api,getAccessToken:async()=>String(++n)},async(_url,init)=>{
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer '+n);
    return response(delta('test')+done);
  });
  await run([row],signal(),sink);
  await run([row],signal(),sink);
  expect(n).toBe(2);
});
it('decodes split UTF-8, ignores reasoning and uses the final completion count once',async()=>{
  const chunks=': keepalive\r\n\r\n'+data({choices:[{delta:{reasoning_content:'hidden'}}]})+
    data({choices:[{delta:{content:'A'}}],usage:{completion_tokens:100}})+delta('🌱')+usage(5)+done.trim();
  const bytes = new TextEncoder().encode(chunks);
  const body = new ReadableStream({ start(c) { for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close(); }});
  const parts:string[]=[];
  const result = await createTransport(api,async()=>response(body))([row],signal(),t=>parts.push(t));
  expect(parts).toEqual(['A','🌱']);
  expect(result.usage).toMatchObject({output:5,prompt:14});
  expect(result.usage.generationMs).toBeUndefined();
  expect(result.usage.firstTextMs).toBeGreaterThanOrEqual(0);
});
it('shows time only for a matching native count and honors a length finish',async()=>{
  const input=delta('hello')+data({choices:[{delta:{},finish_reason:'length'}],timings:{predicted_n:7,predicted_ms:840}});
  for (const n of [0,7,12]){
    const result=await createTransport(api,async()=>response(input+usage(n)+done))([row],signal(),sink);
    expect(result.limited).toBe(true);
    expect(result.usage.output).toBe(n);
    expect(result.usage.generationMs).toBe(n===7?840:undefined);
  }
});
it('delivers text before EOF and cancels an open stream on stop',async()=>{
  let cancelled=false;
  const body = new ReadableStream({
    start(c){c.enqueue(new TextEncoder().encode(delta('first')));},
    cancel(){cancelled=true;},
  });
  const controller=new AbortController();
  const emit=vi.fn(()=>controller.abort());
  await expect(createTransport(api,async()=>response(body))([row],controller.signal,emit)).rejects.toThrow();
  expect(emit).toHaveBeenCalledWith('first');
  expect(cancelled).toBe(true);
});
it.each([delta('partial'),data({error:{message:'private'}})+done,done,'data: invalid\n\n'])('rejects missing, interrupted or invalid output',async body=>{
  await expect(createTransport(api,async()=>response(body))([row],signal(),sink)).rejects.toThrow();
});
it('surfaces the retry delay without revealing server text or retrying',async()=>{
  const request=vi.fn(async()=>new Response('sensitive',{status:429,headers:{'Retry-After':'3'}}));
  await expect(createTransport(api,request)([row],signal(),sink)).rejects.toThrow('Busy. Try again in 3 seconds.');
  expect(request).toHaveBeenCalledTimes(1);
});
it('keeps failed turns out of future requests, replaces retries and isolates instances',async()=>{
  vi.stubGlobal('requestAnimationFrame',()=>1);
  vi.stubGlobal('cancelAnimationFrame',sink);
  const requests:Row[][]=[];
  const send:Transport=async(rows,_signal,emit)=>{
    requests.push(rows);
    emit('answer '+requests.length);
    if (requests.length===1) throw new Error('internal failure');
    return {usage:{},limited:false};
  };
  const a=new Session({layout:'thread'},send), b=new Session({},send);
  const wait=async()=>{await vi.waitFor(()=>expect(a.get().busy).toBe(false), {interval:1});};
  expect(a.send('one')).toBe(true);
  expect(a.send('duplicate')).toBe(false);
  await wait();
  a.send('two'); await wait();
  a.retry(); await wait();
  a.send('three'); await wait();
  expect(requests[1]).toEqual([{role:'user',content:'two'}]);
  expect(requests[2]).toEqual(requests[1]);
  expect(requests[3].map(m=>m.content)).toEqual(['two','answer 3','three']);
  expect(b.get().chats[0].messages).toEqual([]);
  a.newChat();
  expect(a.get().chats).toHaveLength(1);
  expect(a.get().chats[0].messages).toEqual([]);
  a.destroy(); expect(a.send('closed')).toBe(false);
});
it('unblocks a stopped request even if the token callback never resolves',async()=>{
  const view=new Session({...api,getAccessToken:()=>new Promise<string>(()=>{})});
  expect(view.send('test')).toBe(true);
  view.stop();
  await vi.waitFor(()=>expect(view.get().busy).toBe(false), {interval:1});
  expect(view.get().chats[0].messages.at(-1)?.status).toBe('stopped');
});
it('clears a request before any text arrives and discards a late response',async()=>{
  let finish!:()=>void;
  const run:Transport=(_rows,_signal,emit)=>new Promise(resolve=>{
    finish=()=>{emit('late');resolve({usage:{},limited:false});};
  });
  const view=new Session({layout:'compact'},run);
  view.send('sample');
  view.newChat();
  finish();
  await Promise.resolve();
  expect(view.get().chats[0].messages).toEqual([]);
  expect(view.get().busy).toBe(false);
});
