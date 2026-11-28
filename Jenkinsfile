// Jenkinsfile Laparin (K04)
// Bisa jalan di Jenkins Linux / Jenkins dalam container (pakai `sh`)
// maupun Jenkins yang dipasang langsung di Windows + Docker Desktop (pakai `bat`/`powershell`).

// Jalankan satu perintah: `sh` di Linux/Mac, `bat` di Windows.
def cmd(String command) {
  if (isUnix()) {
    sh command
  } else {
    bat "@${command}"
  }
}

// Sama seperti cmd(), tetapi mengembalikan exit code (tidak menggagalkan build).
def runStatus(String command) {
  return isUnix() ? sh(script: command, returnStatus: true)
                  : bat(script: "@${command}", returnStatus: true)
}

// Referensi variabel environment sesuai shell: $NAMA (sh) atau %NAMA% (bat).
def v(String name) {
  return isUnix() ? "\$${name}" : "%${name}%"
}

pipeline {
  agent any

  options {
    skipDefaultCheckout(true)      // checkout dilakukan sekali di stage 'Checkout'
    disableConcurrentBuilds()      // cegah dua deploy bentrok di mesin yang sama
    timeout(time: 30, unit: 'MINUTES')
  }

  // Tantangan K04: pipeline berparameter staging / production
  parameters {
    choice(name: 'TARGET', choices: ['staging', 'production'], description: 'Lingkungan tujuan deploy')
  }

  environment {
    // params.TARGET bernilai null pada build pertama (parameter belum terdaftar),
    // jadi beri default 'staging' agar PROJECT tidak menjadi "laparin-null".
    DEPLOY_ENV = "${params.TARGET ?: 'staging'}"
    // Harus <username Docker Hub di credential 'dockerhub-credentials'>/laparin,
    // kalau tidak, push ditolak: "push access denied ... insufficient_scope".
    IMAGE      = 'wahyuda11/laparin'
    IMAGE_TAG  = "${env.BUILD_NUMBER}"
    APP_PORT   = "${(params.TARGET ?: 'staging') == 'production' ? '8000' : '8001'}"
    PROJECT    = "laparin-${params.TARGET ?: 'staging'}"
    ENV_CRED   = "laparin-env-${params.TARGET ?: 'staging'}"   // Secret file di Jenkins Credentials
  }

  stages {
    stage('Checkout') {
      steps { checkout scm }
    }

    stage('Cek Tools') {
      // Gagal cepat dengan pesan jelas kalau Jenkins belum bisa memakai docker / compose / curl
      steps {
        script {
          echo "Agent: ${isUnix() ? 'Linux/Mac (sh)' : 'Windows (bat)'} | target: ${env.DEPLOY_ENV} | port: ${env.APP_PORT}"
          cmd 'docker version'
          cmd 'docker compose version'
          cmd 'curl --version'
        }
      }
    }

    stage('Test') {
      steps { script { cmd "docker build --target test -t ${v('IMAGE')}:test ." } }
    }

    stage('Build Image') {
      steps {
        script { cmd "docker build --target runtime -t ${v('IMAGE')}:${v('IMAGE_TAG')} -t ${v('IMAGE')}:latest ." }
      }
    }

    stage('Push Image') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub-credentials',
                         usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
          script {
            // Cek dulu: namespace image harus sama dengan akun yang login ke Docker Hub
            if (!env.IMAGE.startsWith("${env.DH_USER}/")) {
              error("IMAGE '${env.IMAGE}' bukan milik akun Docker Hub di credential 'dockerhub-credentials'. " +
                    "Ubah IMAGE di Jenkinsfile menjadi '<username-dockerhub>/laparin'.")
            }
            if (isUnix()) {
              sh 'echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin'
            } else {
              // Jangan pakai pipe di PowerShell 5: ia menambahkan CRLF ke password sehingga
              // Docker Hub membalas "incorrect username or password". Kirim sebagai argumen;
              // PowerShell tetap aman untuk karakter khusus (&, ^, %, ...).
              powershell 'docker login -u $env:DH_USER -p $env:DH_PASS; exit $LASTEXITCODE'
            }
            cmd "docker push ${v('IMAGE')}:${v('IMAGE_TAG')}"
            cmd "docker push ${v('IMAGE')}:latest"
          }
        }
      }
    }

    stage('Deploy') {
      steps {
        withCredentials([file(credentialsId: env.ENV_CRED, variable: 'ENVFILE')]) {
          script {
            // IMAGE, IMAGE_TAG dan APP_PORT dari blok environment mengalahkan nilai
            // di --env-file, jadi image & port yang dipakai compose sesuai build ini.
            def dc = "docker compose -p ${v('PROJECT')} --env-file \"${v('ENVFILE')}\""
            cmd "${dc} pull app"
            cmd "${dc} up -d db"
            cmd "${dc} run --rm app node src/migrate.js"
            cmd "${dc} run --rm app node src/seed.js"
            cmd "${dc} up -d --remove-orphans"
            cmd "${dc} ps"
          }
        }
      }
    }

    stage('Smoke Test') {
      steps {
        script {
          // 'localhost'            -> Jenkins terpasang langsung di mesin (Windows/Linux)
          // 'host.docker.internal' -> Jenkins berjalan di dalam container
          def hosts = ['localhost', 'host.docker.internal']
          def nullOut = isUnix() ? '/dev/null' : 'NUL'
          def ok = false
          for (int i = 1; i <= 20 && !ok; i++) {
            for (int h = 0; h < hosts.size() && !ok; h++) {
              def url = "http://${hosts[h]}:${env.APP_PORT}/health"
              echo "percobaan ${i}: ${url}"
              ok = (runStatus("curl -fsS -o ${nullOut} ${url}") == 0)
            }
            if (!ok) { sleep(time: 5, unit: 'SECONDS') }
          }
          if (!ok) { error('Smoke test gagal: /health tidak membalas 200') }
          echo 'Smoke test OK: /health membalas 200'
        }
      }
    }
  }

  post {
    always  { script { runStatus('docker logout') } }
    success { echo "Pipeline SUKSES: Laparin (${env.DEPLOY_ENV}) ter-deploy dengan tag ${env.BUILD_NUMBER}" }
    failure { echo "Pipeline GAGAL: cek stage yang merah (target: ${env.DEPLOY_ENV})" }
  }
}
