import {fetchReport,memo,TICKERS} from '../src/agent.mjs';
for(const s of ['SOL','BONK','SKR']){const r=await fetchReport(TICKERS[s]);console.log(memo(r));console.log('---')}
