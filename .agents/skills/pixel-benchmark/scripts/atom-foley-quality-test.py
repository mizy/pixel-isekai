"""Actual nonmusic library regression and destructive controls in temporary copies only."""
from pathlib import Path
import importlib.util,json,shutil,tempfile,unittest,hashlib,sys
import numpy as np
script=Path(__file__).with_name('atom-foley-quality.py')
spec=importlib.util.spec_from_file_location('foley_quality',script);mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
ROOT=Path('art-source/audio-atoms-v1/cc0-foley-01').resolve()
class FoleyTest(unittest.TestCase):
 def test_actual_source_replay_and_candidate_gain(self):
  a=mod.audit(ROOT);b=json.loads((ROOT/'benchmark-v2/quality.json').read_text())
  self.assertEqual(a['count'],27);self.assertEqual(a['observed'],27)
  for k in ['rows','groups','negativeControls','immutableInputSha256','licenseFacts']:self.assertEqual(a[k],b[k])
  self.assertTrue(all(g['structureStatus']=='OBSERVED' for g in a['groups']))
  g=next(g for g in a['groups'] if g['id']=='scroll-turn-paper')
  self.assertEqual(g['status'],'REVIEW');self.assertGreater(g['beforeSpreadDb'],12);self.assertLess(g['afterSpreadDb'],.03)
  self.assertTrue(all(x['afterEstimated4xTruePeakDbFS']<=-3.09 for x in g['recommended']))
 def test_real_source_hash_swap_and_licensing_control(self):
  with tempfile.TemporaryDirectory() as td:
   p=Path(td)/'source';shutil.copytree(ROOT,p,ignore=shutil.ignore_patterns('benchmark-v2','preview','review.html'))
   data=json.loads((p/'asset-manifest.json').read_text())
   a,b=data['groups'][0]['variants'];(p/a['sourceFile']).write_bytes((p/b['sourceFile']).read_bytes())
   out=mod.audit(p);bad=next(x for x in out['rows'] if x['id']==a['id'])
   self.assertEqual(bad['status'],'FAIL');self.assertFalse(bad['fields']['provenance']);self.assertFalse(bad['fields']['editExact'])
   # Unrelated replacement text must not qualify as previously verified local receipt.
   (p/'licenses/tinyworlds-source-receipt.txt').write_text('unrelated')
   q=mod.audit(p);self.assertFalse(q['licenseFacts']['tinyworlds']['valid']);self.assertTrue(any(r['status']=='FAIL' for r in q['rows'] if r['group']=='footstep-wood'))
 def test_actual_distinct_pcm_and_gain_only_duplicate(self):
  m=json.loads((ROOT/'asset-manifest.json').read_text());a,b=m['groups'][0]['variants']
  _,x=mod.wave_read(ROOT/a['path']);_,y=mod.wave_read(ROOT/b['path'])
  self.assertFalse(mod.same_shape(x,y));self.assertTrue(mod.same_shape(x,np.round(x*.5).astype('<i2')))
  self.assertFalse(mod.checks(mod.metrics(np.zeros_like(x)/32768))['audible'])
if __name__=='__main__':unittest.main()
