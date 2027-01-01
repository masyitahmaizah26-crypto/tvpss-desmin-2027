-- =============================================================================
-- TVPSS DESMIN 2027 – PENDAFTARAN PUKAL KESEMUA 11 AHLI KRU (SUPABASE AUTH)
-- Jalankan skrip ini di Supabase SQL Editor SELEPAS 001_init_tvpss_2027.sql
--
-- PENTING (KESELAMATAN):
-- Gantikan '<KATA_LALUAN_KRU>' di baris v_shared_password dengan kata laluan
-- pilihan anda sebelum menjalankan skrip ini di Supabase.
-- Jangan simpan kata laluan sebenar dalam repositori kod sumber.
-- =============================================================================

DO $$
DECLARE
  v_shared_password TEXT := '<KATA_LALUAN_KRU>';
  v_member RECORD;
  v_user_id UUID;
  v_email TEXT;
  v_list CONSTANT TEXT[] := ARRAY[
    'DAHLIA BINTI AHMAD JOHANIE',
    'NUR SHAFIERA ARISSA BINTI SAIFULISAM',
    'HUDA BATRISYIA BINTI KHAIRUL ANUAR',
    'VETO GLORY THOMAS',
    'DAYANG NUR AINUL MADIAH BINTI ABANG ISWANDI',
    'NAZRIL HILMAN HAQIMI BIN SYAZRIL AMRI',
    'HANNA SAFIA BINTI MOHAMED FAHMIE',
    'NUR IZZATI NADHIRAH BINTI MOHD SAIDI',
    'KU AISYARINA BINTI KU ALIAS',
    'MUHAMMAD RAYYAN DANISH',
    'AKIRA'
  ];
  v_emails CONSTANT TEXT[] := ARRAY[
    'dahlia.tvpss2027@desmin.edu.my',
    'shafiera.tvpss2027@desmin.edu.my',
    'huda.tvpss2027@desmin.edu.my',
    'veto.tvpss2027@desmin.edu.my',
    'dayang.tvpss2027@desmin.edu.my',
    'nazril.tvpss2027@desmin.edu.my',
    'hanna.tvpss2027@desmin.edu.my',
    'izzati.tvpss2027@desmin.edu.my',
    'kuaisyarina.tvpss2027@desmin.edu.my',
    'rayyan.tvpss2027@desmin.edu.my',
    'akira.tvpss2027@desmin.edu.my'
  ];
  i INT;
BEGIN
  IF v_shared_password = '<KATA_LALUAN_KRU>' OR char_length(v_shared_password) < 6 THEN
    RAISE EXCEPTION 'Sila gantikan <KATA_LALUAN_KRU> dengan kata laluan sebenar (min 6 aksara) sebelum menjalankan skrip ini.';
  END IF;

  FOR i IN 1..array_length(v_list, 1) LOOP
    v_email := v_emails[i];

    SELECT id, name INTO v_member
    FROM public.crew_members
    WHERE upper(name) = upper(v_list[i])
    LIMIT 1;

    IF v_member.id IS NULL THEN
      INSERT INTO public.crew_members (name, email, active, joined_year)
      VALUES (v_list[i], v_email, TRUE, 2027)
      RETURNING id, name INTO v_member;
    ELSE
      UPDATE public.crew_members SET email = v_email WHERE id = v_member.id;
    END IF;

    SELECT id INTO v_user_id FROM auth.users WHERE email = v_email LIMIT 1;

    IF v_user_id IS NULL THEN
      v_user_id := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at
      ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_email,
        crypt(v_shared_password, gen_salt('bf')),
        now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('display_name', v_member.name),
        now(),
        now()
      );

      INSERT INTO auth.identities (
        id,
        user_id,
        identity_data,
        provider,
        provider_id,
        last_sign_in_at,
        created_at,
        updated_at
      ) VALUES (
        gen_random_uuid(),
        v_user_id,
        jsonb_build_object('sub', v_user_id::text, 'email', v_email),
        'email',
        v_user_id::text,
        now(),
        now(),
        now()
      );
    ELSE
      UPDATE auth.users
      SET encrypted_password = crypt(v_shared_password, gen_salt('bf')),
          updated_at = now()
      WHERE id = v_user_id;
    END IF;

    INSERT INTO public.profiles (id, email, display_name, role, crew_id)
    VALUES (v_user_id, v_email, v_member.name, 'crew', v_member.id)
    ON CONFLICT (id) DO UPDATE
      SET display_name = EXCLUDED.display_name,
          role = 'crew',
          crew_id = EXCLUDED.crew_id;
  END LOOP;
END $$;
