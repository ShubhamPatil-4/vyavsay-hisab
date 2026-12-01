#!/usr/bin/env node
// Starts the Auth + Firestore emulators. Local data is kept in ./emulator-data between runs.
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';

const args = ['emulators:start', '--only', 'auth,firestore', '--project', 'demo-spray-hisab', '--export-on-exit=./emulator-data'];
if (existsSync('./emulator-data/firebase-export-metadata.json')) args.push('--import=./emulator-data');

const child = spawn('npx', ['firebase', ...args], { stdio: 'inherit', shell: process.platform === 'win32' });
child.on('exit', (code) => process.exit(code ?? 0));
