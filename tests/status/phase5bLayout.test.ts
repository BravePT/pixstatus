import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canonicalSlotIds,
  slotGroupById,
  type CanonicalSlotId,
} from '../../src/config/configContract';
import {
  phase5bServiceAnchors,
  phase5bServiceModules,
} from '../../src/world/scenes/phase5bLayout';

test('Phase 5B maps 24 canonical services into 12 operationally distinct pairs', () => {
  assert.equal(phase5bServiceModules.length, 12);
  assert.equal(phase5bServiceAnchors.length, 24);

  const mappedSlots = phase5bServiceAnchors.map((anchor) => anchor.slotId).sort();
  assert.deepEqual(mappedSlots, [...canonicalSlotIds].sort());
  assert.equal(new Set(mappedSlots).size, canonicalSlotIds.length);

  for (const module of phase5bServiceModules) {
    assert.equal(module.services.length, 2);
    const [left, right] = module.services;

    assert.notEqual(left.slotId, right.slotId);
    assert.notDeepEqual(left.hitPolygon, right.hitPolygon);
    assert.notDeepEqual(left.indicator, right.indicator);
    assert.equal(slotGroupById.get(left.slotId as CanonicalSlotId), module.group);
    assert.equal(slotGroupById.get(right.slotId as CanonicalSlotId), module.group);
  }
});
