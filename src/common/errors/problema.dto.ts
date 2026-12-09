import { ApiProperty } from '@nestjs/swagger';
export class ProblemaDto {
  @ApiProperty() type!: string;
  @ApiProperty() title!: string;
  @ApiProperty() status!: number;
  @ApiProperty() detail!: string;
  @ApiProperty() instance!: string;
  @ApiProperty() codigo!: string;
  @ApiProperty() requestId!: string;
  @ApiProperty({ required: false }) errores?: { campo: string; mensaje: string }[];
}
