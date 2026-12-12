import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { roleMismatchMessage } from '../src/utils/auth.js';

describe('login role selection', () => {
  it('accepts each authenticated role when it matches the selection', () => {
    for (const role of ['farmer', 'operator', 'super_admin']) {
      assert.equal(roleMismatchMessage(role, role), null);
    }
  });

  it('shows a clear mismatch for each role selection', () => {
    const labels = {
      farmer: 'Farmer',
      operator: 'Operator',
      super_admin: 'Admin',
    };

    for (const actualRole of Object.keys(labels)) {
      for (const selectedRole of Object.keys(labels)) {
        if (actualRole === selectedRole) continue;
        const message = roleMismatchMessage(actualRole, selectedRole);
        assert.match(message, new RegExp(`You selected ${labels[selectedRole]}`));
        assert.match(message, new RegExp(`registered as ${labels[actualRole]}`));
      }
    }
  });
});
