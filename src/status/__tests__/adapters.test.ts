import { describe, expect, it } from 'bun:test';
import { normalizeMtnFeed, normalizeDorFeed, normalizeAspenFeed, normalizeStatus, matchOperationalStatus } from '@/status/adapters';
import mtnFixture from './fixtures/mtnfeed.redacted.json';
import dorFixture from './fixtures/dor.redacted.json';
import aspenFixture from './fixtures/aspen.redacted.json';

describe('official status adapters',()=>{
 it('normalizes mtnfeed trails and lifts without exposing credentials',()=>{const r=normalizeMtnFeed('arapahoe-basin-co',mtnFixture);expect(r.trails[0]).toMatchObject({name:'Moose Hollow',status:'open',grooming:'Groomed'});expect(r.lifts[0]?.status).toBe('hold');expect(JSON.stringify(r)).not.toMatch(/bearer/i);});
 it('normalizes DOR reports',()=>{const r=normalizeDorFeed('copper-mountain-co',dorFixture);expect(r.trails[0]?.status).toBe('open');expect(r.lifts[0]?.status).toBe('closed');});
 it('limits Aspen coverage to lifts',()=>{const r=normalizeAspenFeed('aspen-mountain-co',aspenFixture);expect(r.coverage).toEqual({trails:false,lifts:true});expect(r.trails).toHaveLength(0);expect(r.lifts[0]?.name).toBe('Silver Queen Gondola');});
 it('does not equate missing or unexpected status with closed',()=>{expect(normalizeStatus(undefined)).toBe('unknown');expect(normalizeStatus('banana')).toBe('unknown');expect(normalizeStatus('scheduled')).toBe('scheduled');});
});

describe('status matching',()=>{
 it('matches exact normalized names and reports unmatched entries',()=>{const geometry=[{properties:{id:'g1',name:'Moose Hollow'}}];const operational=[{id:'s1',name:'Moose Hollow',status:'open' as const}];const result=matchOperationalStatus(geometry,operational,{});expect(result.features[0]?.properties.liveStatus).toBe('open');expect(result.matched).toBe(1);expect(result.unmatchedStatus).toBe(0);});
 it('uses only curated aliases and never fuzzy matching',()=>{const geometry=[{properties:{id:'g1',name:'BMX'}}];const operational=[{id:'s1',name:'Black Mountain Express',status:'open' as const}];expect(matchOperationalStatus(geometry,operational,{}).matched).toBe(0);expect(matchOperationalStatus(geometry,operational,{'bmx':'black mountain express'}).matched).toBe(1);});
});
