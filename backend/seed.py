"""Makes the demo university: 4 departments, 24 staff, 500 students and all their records.
Every name, phone number and mark is random and made up. Passwords come from the system's secure random source."""
import hashlib, json, random, secrets, sys
from datetime import date, timedelta

ROUNDS = 250_000
BOYS = 'Ahmed Ali Hamza Bilal Usman Umar Hassan Hussain Zain Saad Fahad Faisal Kamran Imran Adnan Junaid Shahzaib Waqas Waleed Talha Taha Rehan Rizwan Asad Awais Danish Farhan Haris Ibrahim Ismail Kashif Mubashir Mudassar Muneeb Nabeel Noman Omer Qasim Raheel Salman Sarmad Shayan Sohail Sufyan Tariq Usama Yasir Zeeshan Zubair Abdullah'.split()
GIRLS = 'Ayesha Fatima Zainab Maryam Hira Iqra Sana Sadia Rabia Mahnoor Amna Anum Areeba Aqsa Bushra Eman Esha Faiza Farah Hafsa Hina Huma Javeria Kainat Khadija Kiran Komal Laiba Maham Maheen Maria Mehwish Minahil Misbah Nadia Nimra Noor Rimsha Saba Saima Samina Sidra Sumaira Tayyaba Tooba Urooj Wajiha Yusra Zara Zoya'.split()
LAST = 'Khan Ahmed Malik Butt Chaudhry Qureshi Sheikh Raza Hussain Shah Iqbal Javed Mehmood Aslam Akram Rashid Siddiqui Abbasi Awan Bhatti Mirza Tanoli Swati Yousafzai Afridi Khattak Gondal Cheema Rajput Baig'.split()
CITIES = 'Haripur Abbottabad Mansehra Havelian Taxila Attock Rawalpindi Islamabad Peshawar Swabi Mardan Hassanabdal'.split()
DEPTS = {'cs': 'Computer Science', 'it': 'Information Technology', 'se': 'Software Engineering', 'ai': 'Artificial Intelligence'}
COMMON = {1: ['Programming Fundamentals|prog|4', 'Calculus and Geometry|math|3', 'Functional English|eng|3'], 3: ['Data Structures|prog|4', 'Database Systems|db|4', 'Linear Algebra|math|3'],
          5: ['Operating Systems|os|4', 'Computer Networks|net|4', 'Web Engineering|web|3'], 7: ['Artificial Intelligence|ai|3', 'Information Security|net|3', 'Final Year Project I||3']}
OWN = {'cs': {1: ['Applied Physics', 'Pakistan Studies'], 3: ['Discrete Structures', 'Digital Logic Design'], 5: ['Theory of Automata', 'Design of Algorithms'], 7: ['Compiler Construction', 'Parallel Computing']},
       'it': {1: ['IT Fundamentals', 'Pakistan Studies'], 3: ['IT Infrastructure', 'Technical Writing'], 5: ['System Administration', 'Multimedia Systems'], 7: ['Cloud Computing', 'IT Project Management']},
       'se': {1: ['Introduction to Software Engineering', 'Pakistan Studies'], 3: ['Requirements Engineering', 'Human Computer Interaction'], 5: ['Software Design', 'Software Construction'], 7: ['Software Quality', 'Software Project Management']},
       'ai': {1: ['Introduction to AI', 'Pakistan Studies'], 3: ['Python for AI', 'Probability and Statistics'], 5: ['Machine Learning', 'Knowledge Representation'], 7: ['Deep Learning', 'Computer Vision']}}
# question | four options, the right one first
BANK = {
    'prog': ['Which data structure works first in, first out?|Queue|Stack|Tree|Graph', 'What is the index of the first item of a C++ array?|0|1|-1|2', 'Which loop always runs at least once?|do while|for|while|foreach', 'What is the average time to find a key in a hash table?|O(1)|O(n)|O(log n)|O(n log n)', 'What does a function that calls itself use?|Recursion|Iteration|Inheritance|Casting', 'Which structure is used to undo the last action?|Stack|Queue|Heap|Graph'],
    'math': ['What is the derivative of x squared?|2x|x|x squared|2', 'What is the determinant of an identity matrix?|1|0|-1|n', 'What is the integral of 1 with respect to x?|x + C|0|1|ln x + C', 'What is sin(90 degrees)?|1|0|-1|0.5', 'A matrix with zero determinant is called?|Singular|Identity|Symmetric|Diagonal', 'What is the slope of y = 3x + 2?|3|2|5|1'],
    'eng': ['Choose the correct sentence.|She goes to college.|She go to college.|She going to college.|She gone to college.', 'What is the plural of "analysis"?|Analyses|Analysises|Analysis|Analysies', 'Which word is an adverb?|Quickly|Quick|Quickness|Quicker', 'What is the opposite of "scarce"?|Plentiful|Rare|Little|Empty', 'Which one is a conjunction?|Because|Table|Run|Blue', 'What is the past tense of "write"?|Wrote|Writed|Written|Writes'],
    'db': ['Which key identifies each row of a table?|Primary key|Foreign key|Index|View', 'Which command removes rows but keeps the table?|DELETE|DROP|ALTER|GRANT', 'What does the C in ACID stand for?|Consistency|Concurrency|Commit|Control', 'Which PL/SQL block part handles errors?|EXCEPTION|DECLARE|BEGIN|CURSOR', 'Which join keeps all rows of the left table?|LEFT JOIN|INNER JOIN|CROSS JOIN|SELF JOIN', 'A foreign key refers to what?|A key of another table|A file|A column name only|A trigger'],
    'os': ['What is a program in execution called?|Process|Thread pool|File|Kernel', 'Which condition is needed for deadlock?|Circular wait|Paging|Caching|Swapping', 'Which scheduler gives each process a time slice?|Round robin|First come first served|Shortest job first|Priority', 'What does virtual memory use on the disk?|Swap space|Boot sector|BIOS|Registers', 'What does a semaphore control?|Access to a shared resource|Screen size|File names|Network speed', 'Which part of the OS is always in memory?|Kernel|Shell|Editor|Compiler'],
    'net': ['Which layer does IP belong to?|Network|Transport|Session|Physical', 'Which port does HTTPS use?|443|80|21|25', 'What does DNS do?|Turns names into IP addresses|Encrypts files|Sends email|Blocks viruses', 'Which protocol is connection oriented?|TCP|UDP|ICMP|ARP', 'What does a firewall do?|Filters traffic|Stores files|Prints pages|Cools the CPU', 'How many bits are in an IPv4 address?|32|64|128|16'],
    'web': ['Which tag makes a link in HTML?|a|link|href|url', 'Which CSS property changes text colour?|color|font|text-color|background', 'Which HTTP method is used to create data?|POST|GET|HEAD|TRACE', 'What does React use to describe the page?|JSX|SQL|YAML|XML schema', 'Which code means "not found"?|404|200|500|301', 'What is Flask?|A Python web framework|A database|A CSS library|A browser'],
    'ai': ['Which search uses a heuristic?|A star|Breadth first|Depth first|Uniform cost', 'Learning from labelled data is called?|Supervised|Unsupervised|Reinforcement|Random', 'What is overfitting?|Good on training data, poor on new data|Too little data stored|A slow computer|A type of robot', 'Which one is an activation function?|ReLU|SQL|DNS|TCP', 'What did Alan Turing propose?|The imitation game|The web|The mouse|The transistor', 'What does a classifier predict?|A category|A password|A file size|A port'],
}

def hash_password(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), ROUNDS).hex()
def new_password(n=10):
    return ''.join(secrets.choice('abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(n))

def make(today=None, hashed=True):
    R = random.SystemRandom()
    today = today or date.today()
    day = lambda n: (today + timedelta(n)).isoformat()
    phone = lambda: f'0300-{R.randint(0, 999):03d}xxxx'
    D = {k: [] for k in 'departments users students staff courses slots enrolments attendance history exams questions attempts fees checkins notices activity_log'.split()}
    D['departments'] = [{'code': k, 'name': v} for k, v in DEPTS.items()]
    used = set()
    def person(girl):
        while True:
            n = f'{R.choice(GIRLS if girl else BOYS)} {R.choice(LAST)}' if girl or R.random() < .6 else f'Muhammad {R.choice(BOYS[:])} {R.choice(LAST)}'
            if n not in used and len(set(n.split())) == len(n.split()): used.add(n); return n
    def user(i, role, face=0, n=10):
        p, s = new_password(n), secrets.token_hex(16)
        D['users'].append({'id': i, 'role': role, 'password': p, 'pass_hash': hash_password(p, s) if hashed else '', 'salt': s, 'active': 1, 'face_required': face, 'face': None})
    user('admin', 'admin', 0, 14)
    posts = ['Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer', 'Lecturer', 'Lecturer']
    for i in range(24):
        d, girl = list(DEPTS)[i // 6], i % 2 == 1
        s = {'id': f'staff-{i + 1:03d}', 'name': person(girl), 'gender': 'Female' if girl else 'Male', 'post': posts[i % 6], 'dept': d, 'phone': phone()}
        s['email'] = f"{s['id']}@portal.example"
        user(s['id'], 'staff'); D['staff'].append(s)
    subject = {}
    for d in DEPTS:
        team, k = [s['id'] for s in D['staff'] if s['dept'] == d], 0
        for sem in (1, 3, 5, 7):
            for n, line in enumerate(COMMON[sem] + [t + '||3' for t in OWN[d][sem]]):
                title, sub, credit = line.split('|')
                c = {'code': f'{d}-{sem}0{n + 1}', 'title': title, 'credit': int(credit), 'dept': d, 'semester': sem, 'staff_id': team[k % 6], 'published': int(n in (0, 1, 3))}
                k += 1; subject[c['code']] = sub; D['courses'].append(c)
                for j in range(2): D['slots'].append({'code': c['code'], 'day_no': (n + j * 2) % 5 + 1, 'start_time': f'{8 + (n + sem // 2 + j) % 6:02d}:30', 'room': f'{d.upper()} {100 + sem * 10 + n}'})
    classes, back = [], 1
    while len(classes) < 10:
        if (today - timedelta(back)).weekday() < 5: classes.append(day(-back))
        back += 2
    for d in DEPTS:
        for i in range(125):
            sem, girl = (1, 3, 5, 7)[i // 32], R.random() < .46
            roll = f'f{26 - sem // 2}-{d}-{i + 1:03d}'
            name = person(girl)
            level = min(.97, max(.35, R.gauss(.7, .13)))
            D['students'].append({'roll': roll, 'name': name, 'father': f'{R.choice(BOYS)} {name.split()[-1]}', 'gender': 'Female' if girl else 'Male', 'dept': d, 'semester': sem, 'section': 'AB'[i % 2], 'email': f'{roll}@portal.example',
                                  'phone': phone(), 'city': R.choice(CITIES), 'dob': date(2008 - sem // 2 - R.randint(0, 1), R.randint(1, 12), R.randint(1, 28)).isoformat(), 'admitted': f'{2026 - sem // 2}-09-01', 'level': level})
            user(roll, 'student', 1)
            for s in range(1, sem): D['history'].append({'roll': roll, 'semester': s, 'gpa': round(min(4, max(2, level * 4.3 + R.gauss(0, .2))), 2)})
            for s in range(1, sem + 1): D['fees'].append({'roll': roll, 'semester': s, 'amount': 58000, 'due_day': day(-60 - (sem - s) * 180) if s < sem or R.random() < .5 else day(20), 'paid_day': day(-70 - (sem - s) * 180) if s < sem or R.random() < .7 else None})
            for c in D['courses']:
                if (c['dept'], c['semester']) != (d, sem): continue
                m = lambda top: max(0, min(top, round((level + R.gauss(0, .1)) * top * 2) / 2))
                D['enrolments'].append({'roll': roll, 'code': c['code'], 'mid': m(30), 'work': m(20), 'final_mark': m(50) if c['published'] else None})
                D['attendance'] += [{'roll': roll, 'code': c['code'], 'class_day': x, 'present': int(R.random() < .72 + level * .25)} for x in classes]
    qid = 0
    for c in D['courses']:
        n, sub = int(c['code'][-1]), subject[c['code']]
        def exam(title, kind, when, status, minutes=90, room=None):
            D['exams'].append({'id': len(D['exams']) + 1, 'code': c['code'], 'title': title, 'kind': kind, 'exam_day': when, 'start_time': f'{9 + n % 3 * 2:02d}:00', 'minutes': minutes, 'room': room, 'status': status})
            return D['exams'][-1]['id']
        exam('Final exam', 'centre', day(12 + n * 2), 'scheduled', 180, f'Hall {n}')
        for title, status, when in (('Quiz 1', 'closed', -9), ('Quiz 2', 'live', 0)):
            if not sub or n > 2: continue
            e, qs = exam(title, 'online', day(when), status, 10), []
            for line in R.sample(BANK[sub], 5):
                q, *o = line.split('|'); right = o[0]; R.shuffle(o); qid += 1
                qs.append({'id': qid, 'exam_id': e, 'body': q, **dict(zip('abcd', o)), 'answer': 'abcd'[o.index(right)], 'mark': 2})
            D['questions'] += qs
            if status == 'closed':
                for s in D['students']:
                    if (s['dept'], s['semester']) == (c['dept'], c['semester']) and R.random() < .93:
                        D['attempts'].append({'exam_id': e, 'roll': s['roll'], 'started_at': day(when) + 'T10:00', 'submitted_at': f'{day(when)}T10:0{R.randint(3, 9)}', 'answers': None, 'score': sum(2 for _ in qs if R.random() < s['level'] + .1), 'leaves': R.choice([0, 0, 0, 1, 2])})
    for s in D['students']: s.pop('level')
    for i, (t, b, a) in enumerate([('Final exam date sheet', 'The date sheet is on the Exam Centre page. Print your admit card and bring it to the hall.', 'students'), ('Quiz 2 is open', 'Open the Online Exams page. You have 10 minutes once you start.', 'students'), ('Marks for final exams', 'Please enter final marks within 7 days of each paper.', 'staff'), ('Fee for this semester', 'Pay the semester fee before the due date shown on your Fees page.', 'students'), ('Library timing', 'The library is open from 8 AM to 8 PM on working days.', 'all')]):
        D['notices'].append({'id': i + 1, 'title': t, 'body': b, 'audience': a, 'author': 'Admin office', 'posted_at': day(-i * 2) + 'T09:00'})
    return D

if __name__ == '__main__':
    json.dump(make(), open(sys.argv[1] if len(sys.argv) > 1 else 'seed.json', 'w'))
