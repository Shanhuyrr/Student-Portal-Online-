-- Every change to the data goes through this package. Flask only calls it, so the rules live in one place.
create or replace package portal as
  function login_state(p_id varchar2) return varchar2;
  procedure login_done(p_id varchar2, p_ok number);
  procedure checkin(p_roll varchar2);
  procedure save_face(p_id varchar2, p_face clob);
  procedure set_password(p_by varchar2, p_id varchar2, p_hash varchar2, p_salt varchar2);
  procedure set_user(p_by varchar2, p_id varchar2, p_active number, p_face number, p_reset number);
  procedure save_student(p_by varchar2, p_json clob, p_hash varchar2, p_salt varchar2);
  procedure save_staff(p_by varchar2, p_json clob, p_hash varchar2, p_salt varchar2);
  procedure save_exam(p_by varchar2, p_json clob, p_id out number);
  procedure exam_status(p_by varchar2, p_id number, p_status varchar2);
  procedure start_attempt(p_roll varchar2, p_exam number);
  procedure submit_attempt(p_roll varchar2, p_exam number, p_answers clob, p_leaves number);
  procedure save_marks(p_by varchar2, p_code varchar2, p_json clob);
  procedure save_attendance(p_by varchar2, p_code varchar2, p_day varchar2, p_json clob);
  procedure publish(p_by varchar2, p_code varchar2, p_on number);
  procedure pay_fee(p_by varchar2, p_roll varchar2, p_semester number);
  procedure add_notice(p_by varchar2, p_author varchar2, p_title varchar2, p_body varchar2, p_audience varchar2, p_id out number);
  procedure delete_notice(p_by varchar2, p_id number);
end portal;
/
create or replace package body portal as
  procedure fail(p_text varchar2) is
  begin
    raise_application_error(-20001, p_text);
  end;

  procedure note(p_who varchar2, p_what varchar2) is
  begin
    insert into activity_log (who, what) values (p_who, substr(p_what, 1, 400));
  end;

  function role_of(p_id varchar2) return varchar2 is
    v users.role%type;
  begin
    select role into v from users where id = p_id and active = 1;
    return v;
  exception when no_data_found then return 'none';
  end;

  procedure need_admin(p_by varchar2) is
  begin
    if role_of(p_by) <> 'admin' then fail('Only the admin can do this.'); end if;
  end;

  -- A teacher can touch only the courses given to that teacher. The admin can touch all.
  procedure need_course(p_by varchar2, p_code varchar2) is
    n number;
  begin
    if role_of(p_by) = 'admin' then return; end if;
    select count(*) into n from courses where code = p_code and staff_id = p_by;
    if n = 0 or role_of(p_by) <> 'staff' then fail('This course is not yours.'); end if;
  end;

  function login_state(p_id varchar2) return varchar2 is
    v users%rowtype;
  begin
    select * into v from users where id = p_id;
    if v.active = 0 then return 'blocked'; end if;
    if v.locked_until > systimestamp then return 'locked'; end if;
    return 'open';
  exception when no_data_found then return 'open';
  end;

  -- Five wrong passwords lock the account for 10 minutes.
  procedure login_done(p_id varchar2, p_ok number) is
  begin
    if p_ok = 1 then
      update users set failed = 0, locked_until = null where id = p_id;
      note(p_id, 'Signed in');
    else
      update users set failed = failed + 1, locked_until = case when failed + 1 >= 5 then systimestamp + interval '10' minute end where id = p_id;
      update users set failed = 0 where id = p_id and failed >= 5;
    end if;
  end;

  procedure checkin(p_roll varchar2) is
    n number;
  begin
    select count(*) into n from checkins where roll = p_roll and checkin_at >= trunc(systimestamp);
    if n = 0 then insert into checkins (roll) values (p_roll); end if;
  end;

  procedure save_face(p_id varchar2, p_face clob) is
  begin
    update users set face = p_face where id = p_id and face is null;
    if sql%rowcount = 0 then fail('A face is already saved. Ask the admin to reset it.'); end if;
    note(p_id, 'Face ID saved');
  end;

  procedure set_password(p_by varchar2, p_id varchar2, p_hash varchar2, p_salt varchar2) is
  begin
    if p_by <> p_id then need_admin(p_by); end if;
    update users set pass_hash = p_hash, salt = p_salt, failed = 0, locked_until = null where id = p_id;
    if sql%rowcount = 0 then fail('No such account.'); end if;
    note(p_by, 'New password for ' || p_id);
  end;

  procedure set_user(p_by varchar2, p_id varchar2, p_active number, p_face number, p_reset number) is
  begin
    need_admin(p_by);
    if p_id = p_by then fail('You cannot change your own access.'); end if;
    update users set active = p_active, face_required = p_face, face = case when p_reset = 1 then null else face end where id = p_id;
    if sql%rowcount = 0 then fail('No such account.'); end if;
    note(p_by, 'Access changed for ' || p_id);
  end;

  procedure save_student(p_by varchar2, p_json clob, p_hash varchar2, p_salt varchar2) is
    r students%rowtype;
    n number;
  begin
    need_admin(p_by);
    select roll, name, father, gender, dept, semester, section, email, phone, city, to_date(dob, 'YYYY-MM-DD'), trunc(sysdate) into r
      from json_table(p_json, '$' columns (roll varchar2(30), name varchar2(80), father varchar2(80), gender varchar2(6), dept varchar2(4), semester number, section varchar2(1), email varchar2(80), phone varchar2(20), city varchar2(40), dob varchar2(10)));
    if not regexp_like(r.roll, '^f[0-9]{2}-[a-z]{2}-[0-9]{3}$') then fail('Roll number must look like f26-cs-126.'); end if;
    select count(*) into n from users where id = r.roll;
    if n = 0 then
      if p_hash is null then fail('No such student.'); end if;
      insert into users (id, role, pass_hash, salt, face_required) values (r.roll, 'student', p_hash, p_salt, 1);
      insert into students values r;
      insert into fees (roll, semester, amount, due_day) values (r.roll, r.semester, 58000, trunc(sysdate) + 30);
    else
      update students set name = r.name, father = r.father, gender = r.gender, dept = r.dept, semester = r.semester, section = r.section, email = r.email, phone = r.phone, city = r.city, dob = r.dob where roll = r.roll;
    end if;
    insert into enrolments (roll, code) select r.roll, c.code from courses c where c.dept = r.dept and c.semester = r.semester
      and not exists (select 1 from enrolments e where e.roll = r.roll and e.code = c.code);
    note(p_by, 'Student saved: ' || r.roll);
  end;

  procedure save_staff(p_by varchar2, p_json clob, p_hash varchar2, p_salt varchar2) is
    r staff%rowtype;
    n number;
  begin
    need_admin(p_by);
    select id, name, gender, post, dept, email, phone into r
      from json_table(p_json, '$' columns (id varchar2(30), name varchar2(80), gender varchar2(6), post varchar2(40), dept varchar2(4), email varchar2(80), phone varchar2(20)));
    if not regexp_like(r.id, '^staff-[0-9]{3}$') then fail('Staff ID must look like staff-025.'); end if;
    select count(*) into n from users where id = r.id;
    if n = 0 then
      if p_hash is null then fail('No such staff member.'); end if;
      insert into users (id, role, pass_hash, salt) values (r.id, 'staff', p_hash, p_salt);
      insert into staff values r;
    else
      update staff set name = r.name, gender = r.gender, post = r.post, dept = r.dept, email = r.email, phone = r.phone where id = r.id;
    end if;
    note(p_by, 'Staff saved: ' || r.id);
  end;

  procedure save_exam(p_by varchar2, p_json clob, p_id out number) is
    r exams%rowtype;
    n number;
  begin
    select id, code, title, kind, to_date(exam_day, 'YYYY-MM-DD'), start_time, minutes, room, 'draft' into r
      from json_table(p_json, '$' columns (id number, code varchar2(10), title varchar2(100), kind varchar2(6), exam_day varchar2(10) path '$.date', start_time varchar2(5) path '$.time', minutes number, room varchar2(30)));
    need_course(p_by, r.code);
    if r.id is null then
      insert into exams (code, title, kind, exam_day, start_time, minutes, room) values (r.code, r.title, r.kind, r.exam_day, r.start_time, r.minutes, r.room) returning id into p_id;
    else
      select code, status into r.code, r.status from exams where id = r.id for update;
      need_course(p_by, r.code);
      select count(*) into n from attempts where exam_id = r.id;
      if n > 0 or r.status in ('live', 'closed') then fail('This exam has started, so it cannot be edited.'); end if;
      update exams set title = r.title, kind = r.kind, exam_day = r.exam_day, start_time = r.start_time, minutes = r.minutes, room = r.room where id = r.id;
      delete from questions where exam_id = r.id;
      p_id := r.id;
    end if;
    insert into questions (exam_id, body, a, b, c, d, answer, mark)
      select p_id, body, a, b, c, d, answer, nvl(mark, 1)
        from json_table(p_json, '$.questions[*]' columns (body varchar2(500) path '$.q', a varchar2(200) path '$.o[0]', b varchar2(200) path '$.o[1]', c varchar2(200) path '$.o[2]', d varchar2(200) path '$.o[3]', answer varchar2(1) path '$.a', mark number path '$.mark'));
    note(p_by, 'Exam saved: ' || r.title || ' (' || r.code || ')');
  end;

  procedure exam_status(p_by varchar2, p_id number, p_status varchar2) is
    v exams%rowtype;
    n number;
  begin
    select * into v from exams where id = p_id for update;
    need_course(p_by, v.code);
    if p_status = 'live' then
      select count(*) into n from questions where exam_id = p_id;
      if v.kind <> 'online' or n = 0 then fail('Only an online exam with questions can be started.'); end if;
    end if;
    if v.status = 'closed' then fail('This exam is closed.'); end if;
    update exams set status = p_status where id = p_id;
    note(p_by, 'Exam ' || p_status || ': ' || v.title || ' (' || v.code || ')');
  exception when no_data_found then fail('No such exam.');
  end;

  procedure start_attempt(p_roll varchar2, p_exam number) is
    n number;
  begin
    select count(*) into n from exams x join enrolments e on e.code = x.code where x.id = p_exam and e.roll = p_roll and x.status = 'live' and x.kind = 'online';
    if n = 0 then fail('This exam is not open for you.'); end if;
    select count(*) into n from attempts where exam_id = p_exam and roll = p_roll and submitted_at is not null;
    if n > 0 then fail('You have already submitted this exam.'); end if;
    select count(*) into n from attempts where exam_id = p_exam and roll = p_roll;
    if n = 0 then insert into attempts (exam_id, roll) values (p_exam, p_roll); note(p_roll, 'Exam started: ' || p_exam); end if;
  end;

  -- The score is worked out here, never in the browser. Two minutes are allowed for a slow connection.
  procedure submit_attempt(p_roll varchar2, p_exam number, p_answers clob, p_leaves number) is
    v_started timestamp;
    v_minutes number;
    v_score number;
  begin
    select a.started_at, x.minutes into v_started, v_minutes from attempts a join exams x on x.id = a.exam_id
      where a.exam_id = p_exam and a.roll = p_roll and a.submitted_at is null for update of a.submitted_at;
    if systimestamp > v_started + numtodsinterval(v_minutes + 2, 'MINUTE') then
      v_score := 0;
    else
      select nvl(sum(q.mark), 0) into v_score from questions q
        join json_table(p_answers, '$[*]' columns (id number, a varchar2(1))) j on j.id = q.id and j.a = q.answer where q.exam_id = p_exam;
    end if;
    update attempts set submitted_at = systimestamp, answers = p_answers, score = v_score, leaves = p_leaves where exam_id = p_exam and roll = p_roll;
    note(p_roll, 'Exam submitted: ' || p_exam);
  exception when no_data_found then fail('Start the exam first.');
  end;

  procedure save_marks(p_by varchar2, p_code varchar2, p_json clob) is
  begin
    need_course(p_by, p_code);
    merge into enrolments e using (select * from json_table(p_json, '$[*]' columns (roll varchar2(30), mid number, work number, final_mark number path '$.final'))) j
      on (e.roll = j.roll and e.code = p_code)
      when matched then update set e.mid = j.mid, e.work = j.work, e.final_mark = j.final_mark;
    note(p_by, 'Marks saved: ' || p_code);
  end;

  procedure save_attendance(p_by varchar2, p_code varchar2, p_day varchar2, p_json clob) is
  begin
    need_course(p_by, p_code);
    if to_date(p_day, 'YYYY-MM-DD') > trunc(sysdate) + 1 then fail('The date is in the future.'); end if;
    merge into attendance t using (select e.roll, nvl2(j.roll, 1, 0) present from enrolments e left join json_table(p_json, '$[*]' columns (roll varchar2(30) path '$')) j on j.roll = e.roll where e.code = p_code) s
      on (t.roll = s.roll and t.code = p_code and t.class_day = to_date(p_day, 'YYYY-MM-DD'))
      when matched then update set t.present = s.present
      when not matched then insert (roll, code, class_day, present) values (s.roll, p_code, to_date(p_day, 'YYYY-MM-DD'), s.present);
    note(p_by, 'Attendance saved: ' || p_code || ', ' || p_day);
  end;

  procedure publish(p_by varchar2, p_code varchar2, p_on number) is
  begin
    need_admin(p_by);
    update courses set published = p_on where code = p_code;
    note(p_by, case p_on when 1 then 'Result published: ' else 'Result hidden: ' end || p_code);
  end;

  procedure pay_fee(p_by varchar2, p_roll varchar2, p_semester number) is
  begin
    need_admin(p_by);
    update fees set paid_day = trunc(sysdate) where roll = p_roll and semester = p_semester and paid_day is null;
    if sql%rowcount = 0 then fail('This fee is already paid.'); end if;
    note(p_by, 'Fee received: ' || p_roll || ', semester ' || p_semester);
  end;

  procedure add_notice(p_by varchar2, p_author varchar2, p_title varchar2, p_body varchar2, p_audience varchar2, p_id out number) is
  begin
    if role_of(p_by) not in ('admin', 'staff') then fail('Students cannot post notices.'); end if;
    if role_of(p_by) = 'staff' and p_audience <> 'students' then fail('Staff notices go to students only.'); end if;
    insert into notices (title, body, audience, author) values (p_title, p_body, p_audience, p_author) returning id into p_id;
    note(p_by, 'Notice posted: ' || p_title);
  end;

  procedure delete_notice(p_by varchar2, p_id number) is
  begin
    need_admin(p_by);
    delete from notices where id = p_id;
    note(p_by, 'Notice deleted: ' || p_id);
  end;
end portal;
/
