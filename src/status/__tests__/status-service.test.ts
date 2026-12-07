import { describe, expect, it, mock } from 'bun:test';
import { fetchOfficialStatus, isAllowedStatusSlug } from '../../../api/_status-service';

describe('status endpoint service',()=>{
 it('strictly allowlists supported resort slugs',()=>{expect(isAllowedStatusSlug('copper-mountain-co')).toBe(true);expect(isAllowedStatusSlug('https://evil.example')).toBe(false);expect(isAllowedStatusSlug('../copper-mountain-co')).toBe(false);});
 it('rejects unsupported slugs before fetching',async()=>{const fetcher=mock();await expect(fetchOfficialStatus('vail-co',fetcher as typeof fetch)).rejects.toThrow(/unsupported/i);expect(fetcher).not.toHaveBeenCalled();});
 it('passes an abort signal and rejects non-json upstream responses',async()=>{const fetcher=mock(async(_url:unknown,init?:RequestInit)=>{expect(init?.signal).toBeDefined();return new Response('<html>blocked</html>',{status:200,headers:{'content-type':'text/html'}})});await expect(fetchOfficialStatus('aspen-mountain-co',fetcher as typeof fetch)).rejects.toThrow(/JSON/i);});
});
