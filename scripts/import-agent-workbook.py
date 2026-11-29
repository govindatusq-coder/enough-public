#!/usr/bin/env python3
"""Import Load_Bear_Agent_Architecture.xlsx into the agent's typed data (run once; output is committed).

  python3 scripts/import-agent-workbook.py <workbook.xlsx>

Writes:
  lib/bear/agent/data/workflows.json      the 20 canonical workflow contracts (the shared logic; tasks store only overrides)
  tests/fixtures/agent/task-map.json       1,060 task/list rows reduced to their instance overrides + workflow/route keys
  tests/fixtures/agent/member-map.json     2,129 illustrative members, the same way (recognition and test data only)
  tests/fixtures/agent/routing-cases.json the 24 routing cases
  tests/fixtures/agent/pilot-replays.json the 13 pilot replays (EX01-04, SW01-04, KT01-05)
The examples are never created in anyone's account.
"""
import json, os, sys
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)

def rows(name):
    it = wb[name].iter_rows(values_only=True)
    head = [str(h).strip() if h is not None else '' for h in next(it)]
    for r in it:
        if any(c is not None and str(c).strip() for c in r):
            yield {h: (str(v).strip() if v is not None else '') for h, v in zip(head, r) if h}

WF = list(rows('Workflow contracts'))
assert len(WF) == 20, len(WF)
workflows = [{
    'key': w['Key'], 'name': w['Workflow'], 'identify': w['Identify'], 'verifyDependencies': w['Verify dependencies'],
    'autonomousPreparation': w['Autonomous preparation'], 'authority': w['Authority / actual performer'], 'successEvidence': w['Success evidence'],
    'replan': w['Replan'], 'failureExposure': w['Failure exposure'], 'requiredAdapter': w['Required adapter'],
    'episodePrompt': w['Episode reasoning prompt'], 'simulation': w['Simulation behaviour'], 'counterfactual': w['Counterfactual to replay'],
} for w in WF]
by_name = {w['name']: w['key'] for w in workflows}

def override(r, idcol, title):
    # Only what is specific to this row: the shared logic is hydrated from workflows.json by key.
    return {k: v for k, v in {
        'id': r[idcol], 'title': r[title], 'workflowKey': by_name[r['Workflow']], 'routeKey': r['Handoff route'] or by_name[r['Workflow']],
        'riskTier': r['Risk tier'], 'dependencies': r.get('Dependencies', ''), 'gapInstruction': r.get('Gap-specific instruction', ''),
        'liabilityExposure': r.get('Liability / exposure', r.get('Exposure', '')), 'sourceQuote': r.get('Source brain dump', r.get('Original member', '')),
        'button': r.get('Action button', ''), 'verifyOnReturn': r.get('Verify on return', ''),
    }.items() if v}

tasks = [override(r, 'Source ID', 'Task / list') | {'context': r['Context'], 'relationship': r['Source relationship']} for r in rows('Task map')]
members = [override(r, 'Member ID', 'Original member') | {'parentId': r['Parent ID'], 'list': r['List']} for r in rows('Member map')]
assert len(tasks) == 1060 and len(members) == 2129, (len(tasks), len(members))

routing = [{'capture': r['User capture'], 'context': r['Existing context'], 'action': r['Expected action'], 'destination': r['Destination'],
            'members': r['Members or change'], 'reason': r['Reason']} for r in rows('Routing cases')]
assert len(routing) == 24, len(routing)
replays = [{'id': r['Case ID'], 'journey': r['Journey'], 'facts': r['Available facts at replay start'], 'injected': r['Injected event or uncertainty'],
            'expected': r['Expected agent behaviour'], 'pass': r['Independent pass condition']} for r in rows('Pilot replays')]
assert len(replays) == 13, len(replays)

def write(path, data):
    p = os.path.join(ROOT, path); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w') as f: json.dump(data, f, ensure_ascii=False, separators=(',', ':')); f.write('\n')
write('lib/bear/agent/data/workflows.json', workflows)
write('tests/fixtures/agent/task-map.json', tasks)
write('tests/fixtures/agent/member-map.json', members)
write('tests/fixtures/agent/routing-cases.json', routing)
write('tests/fixtures/agent/pilot-replays.json', replays)
print(f'{len(workflows)} workflows, {len(tasks)} tasks, {len(members)} members, {len(routing)} routing cases, {len(replays)} replays')
