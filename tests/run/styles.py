# Stops a push where something the code still uses has lost every one of its styles. Compares what is staged with the live version.
import re, subprocess, sys
def git(*a): return subprocess.run(['git', *a], capture_output=True, text=True, check=True).stdout
def files(ref): return (git('ls-tree', '-r', '--name-only', ref, 'moviewriter') if ref else git('ls-files', 'moviewriter')).split('\n')
def read(ref, ends): return '\n'.join(git('show', f'{ref}:{f}') for f in files(ref) if f.endswith(ends))
def names(css): return set(re.findall(r'[.#]([A-Za-z][\w-]*)', re.sub(r'\{[^{}]*\}', '{}', re.sub(r'/\*.*?\*/', '', css, flags=re.S))))
base = sys.argv[1] if len(sys.argv) > 1 else 'origin/main'; now = sys.argv[2] if len(sys.argv) > 2 else ''
gone = names(read(base, '.css')) - names(read(now, '.css')); code = read(now, ('.js', '.mjs', '.html')) if gone else ''
used = [n for n in sorted(gone) if len(n) > 4 and '-' in n and re.search(r'(?<![\w-])' + re.escape(n) + r'(?![\w-])', code)] # short plain words like "back" are also ordinary words
print('FAIL styles: still used, but without any styles: ' + ', '.join(used) if used else 'ok   styles: nothing in use lost its styles'); sys.exit(bool(used))
