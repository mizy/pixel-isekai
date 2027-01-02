// Explicit opt-in only. Both dependencies and checkpoints live outside the checkout.
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { existsSync } from 'node:fs';

const root = join(homedir(), '.cache', 'pixel-isekai', 'sam');
const python = join(root, process.platform==='win32'?'Scripts/python.exe':'bin/python');
const offline = process.argv.includes('--offline');
if (resolve(root).startsWith(process.cwd()+sep)) throw Error('请选择仓库外的用户缓存');
const run = (cmd,args) => execFileSync(cmd,args,{stdio:'inherit'});
if(!process.env.SPLIT_PYTHON && !offline){
  if(!existsSync(python)) run(process.env.PYTHON??'python3',['-m','venv',root]);
  run(python,['-m','pip','install','torch','torchvision','transformers>=4.48,<6','pillow','numpy','opencv-python-headless','safetensors']);
}
run(process.env.SPLIT_PYTHON??python,['-c',`
from transformers import SamModel, SamProcessor
import torch, cv2
from huggingface_hub import snapshot_download
path = snapshot_download('facebook/sam-vit-base',
    revision='70c1a07f894ebb5b307fd9eaaee97b9dfc16068f',
    allow_patterns=['config.json','preprocessor_config.json','model.safetensors'],
    local_files_only=${offline?'True':'False'})
SamProcessor.from_pretrained(path,local_files_only=True)
SamModel.from_pretrained(path,local_files_only=True)
print(path)
`]);
