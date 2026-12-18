#import <Foundation/Foundation.h>
NS_ASSUME_NONNULL_BEGIN
@interface StudioAudio : NSObject
- (instancetype)initWithMutedOutput:(BOOL)muted;
- (void)send:(NSDictionary *)message;
+ (NSArray<NSDictionary<NSString *, id> *> *)outputDevices;
+ (uint32_t)defaultOutputID;
- (BOOL)startOnDevice:(uint32_t)device
         firstChannel:(uint32_t)first
                error:(NSError **)error NS_SWIFT_NAME(start(device:first:));
- (BOOL)isRunningOnDevice:(uint32_t)device
             firstChannel:(uint32_t)first NS_SWIFT_NAME(running(device:first:));
- (void)observeOutputs:(__attribute__((swift_attr("@MainActor"))) void (^)(void))handler;
- (void)rampDown;
- (void)pauseRoute;

- (void)fadeOut;
- (NSDictionary *)meters;
- (BOOL)beginAt:(NSURL *)url error:(NSError **)error;
- (void)finish:(__attribute__((swift_attr("@MainActor"))) void (^)(NSError *_Nullable))completion;
- (void)loop:(NSInteger)index
           url:(nullable NSURL *)url
    completion:(__attribute__((swift_attr("@MainActor"))) void (^)(NSError *_Nullable))completion;
@property(nonatomic, readonly) double sampleRate;
@end
NS_ASSUME_NONNULL_END
