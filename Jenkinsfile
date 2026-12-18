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
    REG = 'ghcr.io/hirushasipsara'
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

    // Day 2 adds: stage('Scan') with Trivy, stage('Push') to GHCR (main only).
  }

  post {
    success { echo "Built 3 images tagged ${env.TAG}" }
    failure { echo 'Build failed: open the red stage and read its log from the bottom up.' }
  }
}
