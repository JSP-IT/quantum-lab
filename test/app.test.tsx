import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { EngineError } from '../src/sim/engine';
import * as db from '../src/storage/db';
import { FakeWorker, testClient } from './helpers';

afterEach(async () => {
  await db.deleteAll();
  location.hash = '';
});

/** The rows of the probability table: outcome, probability, count. */
function probabilityRows(): string[][] {
  const table = document.querySelector('table.probabilities');
  if (!table) return [];
  return [...table.querySelectorAll('tbody tr')].map((r) =>
    [...r.querySelectorAll('th, td')].slice(0, 3).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()),
  );
}

describe('the app', () => {
  it('opens with the Bell example and simulates it in the worker', async () => {
    const workers: FakeWorker[] = [];
    render(<App client={testClient(workers)} />);
    expect(screen.getByLabelText('Circuit name')).toHaveValue('Bell state');
    await waitFor(() =>
      expect(probabilityRows()).toEqual([
        ['|00⟩', '50.00%', 'not run'],
        ['|11⟩', '50.00%', 'not run'],
      ]),
    );
    expect(workers).toHaveLength(1);
    expect(workers[0]!.received[0]).toMatchObject({ type: 'init' });
  });

  it('builds a circuit with the keyboard', async () => {
    const user = userEvent.setup();
    render(<App client={testClient()} />);
    await user.click(screen.getByRole('button', { name: 'New circuit' }));
    expect(screen.getByRole('grid')).toHaveAccessibleName('Circuit, 2 qubits and 8 steps');

    screen.getByRole('gridcell', { name: 'q0, step 1, empty' }).focus();
    await user.keyboard('x');
    expect(screen.getByRole('gridcell', { name: 'q0, step 1, Pauli-X (NOT)' })).toHaveFocus();
    await user.keyboard('{ArrowRight}c');
    expect(screen.getByRole('gridcell', { name: 'q0, step 2, CNOT control, target q1' })).toHaveFocus();
    // |01⟩ with q0 = 1, then the CNOT flips q1: |11⟩.
    await waitFor(() => expect(probabilityRows()).toEqual([['|11⟩', '100.00%', 'not run']]));
    await user.keyboard('{Delete}');
    await waitFor(() => expect(probabilityRows()).toEqual([['|01⟩', '100.00%', 'not run']]));
  });

  it('runs seeded shots, and the same seed gives the same counts', async () => {
    const user = userEvent.setup();
    render(<App client={testClient()} />);
    await waitFor(() => expect(probabilityRows()).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Run shots' }));
    await screen.findByText(/^1,000 shots with seed 42 in/);
    const first = probabilityRows();
    const counts = first.map((r) => Number(r[2]!.replace(/,/g, '')));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1000);
    await user.click(screen.getByRole('button', { name: 'Run shots' }));
    await waitFor(() => expect(document.querySelector('.sampling-status progress')).toBeNull());
    await screen.findByText(/^1,000 shots with seed 42 in/);
    expect(probabilityRows()).toEqual(first);
  });

  it('cancels sampling by ending the worker, and simulates again on a new one', async () => {
    const user = userEvent.setup();
    const workers: FakeWorker[] = [];
    const client = testClient(workers);
    let reject: ((e: unknown) => void) | undefined;
    vi.spyOn(client, 'sample').mockImplementation(() => new Promise((_, r) => (reject = r)));
    const cancel = client.cancel.bind(client);
    vi.spyOn(client, 'cancel').mockImplementation(() => {
      cancel();
      reject?.(new EngineError({ code: 'cancelled' }));
    });
    render(<App client={client} />);
    await waitFor(() => expect(probabilityRows()).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Run shots' }));
    const sampling = screen.getByRole('group', { name: 'Sampling' });
    await user.click(within(sampling).getByRole('button', { name: 'Cancel' }));
    await screen.findByText('Sampling was cancelled.');
    expect(workers[0]!.terminated).toBe(true);
    await waitFor(() => expect(workers).toHaveLength(2));
    await waitFor(() => expect(probabilityRows()).toHaveLength(2));
  });

  it('shows why an imported file was refused, and changes nothing', async () => {
    location.hash = '#/library';
    render(<App client={testClient()} />);
    const file = new File(
      [JSON.stringify({ format: 'quantum-lab-circuits', formatVersion: 1, data: { circuits: [{ name: 'Big', qubits: 40, operations: [] }] } })],
      'big.json',
      { type: 'application/json' },
    );
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The file was not imported. Nothing was changed.');
    expect(alert).toHaveTextContent('Circuit 1 (“Big”)');
    expect(await db.listCircuits()).toEqual([]);
  });

  it('switches the language, and keeps it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App client={testClient()} />);
    await user.selectOptions(screen.getAllByLabelText('Language')[0]!, 'fi');
    expect(screen.getByRole('heading', { level: 1, name: 'Piirieditori' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('fi');
    await waitFor(() => expect(probabilityRows()[0]?.[1]).toBe('50,00 %'));
    unmount();
    render(<App client={testClient()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Piirieditori' })).toBeInTheDocument();
  });
});
