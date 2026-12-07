package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.models.SocialProvider;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.util.StringUtils;

import java.util.Locale;

// 키(아이디·비밀)가 모두 채워진 제공자가 하나라도 있을 때만 OAuth 구성을 켬. 하나도 없으면 OAuth 경로 전체가 꺼짐
public class SocialLoginEnabledCondition implements Condition {

    @Override
    public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
        for (SocialProvider provider : SocialProvider.values()) {
            String prefix = "app.oauth." + provider.name().toLowerCase(Locale.ROOT);
            if (StringUtils.hasText(context.getEnvironment().getProperty(prefix + ".client-id"))
                    && StringUtils.hasText(context.getEnvironment().getProperty(prefix + ".client-secret"))) {
                return true;
            }
        }
        return false;
    }
}
