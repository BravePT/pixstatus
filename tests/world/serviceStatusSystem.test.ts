import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Texture } from 'pixi.js';
import type { ServiceStatus } from '../../src/domain/status';
import type { ServiceModuleTextures } from '../../src/world/entities/ServiceEntity';
import type { HoverSystem } from '../../src/world/systems/HoverSystem';
import { ServiceStatusSystem } from '../../src/world/systems/ServiceStatusSystem';

const side = () => ({ online: Texture.EMPTY, warning: Texture.EMPTY, offline: Texture.EMPTY, unknown: Texture.EMPTY });
const textures: ServiceModuleTextures = { left: side(), right: side() };
const service = (slot: string): ServiceStatus => ({
  id: 'wiki', name: 'Wiki', kind: 'container', group: 'homelab', slot, status: 'online', impact: '', reason: '',
});

test('a service that changes slot moves to its new cabinet', () => {
  const layer = new Container();
  const system = new ServiceStatusSystem(layer, {} as HoverSystem, textures);
  system.setServices([service('homelab-1-1')]);
  const first = layer.children[0];
  system.setServices([service('homelab-1-1')]);
  assert.equal(layer.children[0], first);
  system.setServices([service('homelab-3-1')]);
  assert.equal(layer.children.length, 1);
  assert.notEqual(layer.children[0].zIndex, first.zIndex ?? 0);
  assert.notEqual(layer.children[0], first);
});
