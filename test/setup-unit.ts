import { Logger } from '@nestjs/common';

// Los tests verifican comportamiento, no logs: se silencian.
Logger.overrideLogger(false);
