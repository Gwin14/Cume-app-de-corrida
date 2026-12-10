Pod::Spec.new do |s|
  s.name           = 'HealthWriter'
  s.version        = '1.0.0'
  s.summary        = 'Writes complete workouts (events, samples, route) to HealthKit.'
  s.description    = 'Local Expo module: HKWorkoutBuilder + HKWorkoutRouteBuilder for activities recorded in the app.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'HealthKit', 'CoreLocation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
