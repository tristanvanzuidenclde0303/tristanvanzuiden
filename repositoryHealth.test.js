import{describe,expect,it}from'vitest';import{createDashboardModel}from'./dashboardModel.js';import{getRepositoryHealth}from'./repositoryHealth.js';
describe('repository health',()=>{it('returns a stable score and signals',()=>{const health=getRepositoryHealth(createDashboardModel());expect(health.score).toBeGreaterThan(80);expect(health.signals.length).toBeGreaterThan(0)})})
