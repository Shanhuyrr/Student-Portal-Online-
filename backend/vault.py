"""GitHub Pages cannot run Flask or Oracle. For that version each person gets one file, locked with that person's own password (AES-256-GCM).
Usage: python vault.py seed.json ../frontend/public/vault"""
import base64, gzip, hashlib, json, os, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import views

b64 = lambda b: base64.b64encode(b).decode()
def lock(key, data):
    iv = os.urandom(12)
    return b64(iv + AESGCM(key).encrypt(iv, gzip.compress(json.dumps(data, separators=(',', ':')).encode()), None))
def main(source, out):
    D = json.load(open(source))
    os.makedirs(out, exist_ok=True)
    shared, by = b64(os.urandom(32)), views.group([], 'x')
    index = {t: views.group(D[t], 'roll') for t in 'students attendance enrolments history attempts fees checkins'.split()}
    for q in D['questions']: by[q['exam_id']].append(q)
    for u in D['users']:
        rows = {**D, 'users': [u], **{t: g[u['id']] for t, g in index.items()}} if u['role'] == 'student' else D
        me = {'student': views.student, 'staff': lambda d, i: views.staff({**d, 'users': [u]}, i), 'admin': lambda d, i: views.admin(d)}[u['role']](rows, u['id'])
        if u['role'] == 'student':
            # Questions for the online quiz. The right answer is kept only as a hash, because there is no server to check it.
            for x in me['exams']:
                if x['kind'] == 'online': x['qs'] = [{**views.question(q), 'h': hashlib.sha256(f"{shared}{q['id']}{q['answer']}".encode()).hexdigest()} for q in by[x['id']]]
        # A second salt, so the file key is never the same value as the hash in the database.
        salt = os.urandom(16)
        key = hashlib.pbkdf2_hmac('sha256', u['password'].encode(), salt, 250_000)
        json.dump({'s': b64(salt), 'd': lock(key, {'shared': shared, 'me': me})}, open(f"{out}/{u['id']}.json", 'w'))
if __name__ == '__main__': main(*sys.argv[1:3])
