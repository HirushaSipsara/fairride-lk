pipeline {
  agent any

  options {
    buildDiscarder(logRotator(numToKeepStr: '20'))
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
    timestamps()
  }

  triggers {
    pollSCM('H/2 * * * *')
  }

  environment {
    REG   = 'ghcr.io/hirushasipsara'
    TRIVY = 'aquasec/trivy:0.76.1'
  }

  stages {
    stage('Tag') {
      steps {
        script {
          env.TAG = "sha-${env.GIT_COMMIT.take(7)}"
        }
        echo "Branch ${env.BRANCH_NAME}, image tag ${env.TAG}"
      }
    }

    stage('Test') {
      agent {
        docker {
          image 'node:24-alpine'
          args '-e HOME=/tmp'
          reuseNode true
        }
      }
      steps {
        dir('services/trip-service') { sh 'npm ci && npm test' }
        dir('services/driver-api')   { sh 'npm ci && npm test' }
      }
    }

    stage('Build') {
      steps {
        sh '''
          docker build --pull -t $REG/fairride-driver-api:$TAG   services/driver-api
          docker build --pull -t $REG/fairride-trip-service:$TAG services/trip-service
          docker build --pull -t $REG/fairride-web:$TAG          web
        '''
      }
    }

    stage('Scan') {
      steps {
        sh '''
          for s in driver-api trip-service web; do
            docker run --rm \
              -v /var/run/docker.sock:/var/run/docker.sock \
              -v trivy-cache:/root/.cache/ \
              $TRIVY image --exit-code 1 --severity HIGH,CRITICAL \
                --ignore-unfixed --no-progress \
                $REG/fairride-$s:$TAG
          done
        '''
      }
    }

    stage('Push') {
      when { branch 'main' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'ghcr',
                                          usernameVariable: 'GHCR_USER',
                                          passwordVariable: 'GHCR_TOKEN')]) {
          sh '''
            echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
            for s in driver-api trip-service web; do
              docker push $REG/fairride-$s:$TAG
            done
          '''
        }
      }
    }

    // Day 7: stage('Bump GitOps tag') goes here (main only).
  }

  post {
    always  { sh 'docker logout ghcr.io || true' }
    success { echo "Built 3 images tagged ${env.TAG}" }
    failure { echo 'Build failed: open the red stage and read its log from the bottom up.' }
  }
}
