package com.babyneeds.film.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.ModifyConstant;

import com.babyneeds.MudPrints;

/** For the film the hooves stay dirty for 40 seconds instead of 5, so the trail reaches the bed. */
@Mixin(value = MudPrints.class, remap = false)
public class MudPrintsMixin {
    @ModifyConstant(method = "onClientTick", constant = @Constant(longValue = 100L))
    private static long babyneeds_film$trail(long ticks) {
        return 800L;
    }
}
